package com.neakit.dashboard.service;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.neakit.dashboard.config.AppProperties;
import com.neakit.dashboard.model.Platform;
import com.neakit.dashboard.model.SocialAccount;
import com.neakit.dashboard.platform.FacebookClient;
import com.neakit.dashboard.platform.PlatformException;
import com.neakit.dashboard.platform.TikTokClient;
import com.neakit.dashboard.repo.PostTargetRepository;
import com.neakit.dashboard.repo.SocialAccountRepository;
import com.neakit.dashboard.web.Dtos.AccountDto;
import com.neakit.dashboard.web.Dtos.CreatorInfoDto;

/** Connects and disconnects TikTok accounts and Facebook Pages (OAuth), and keeps tokens fresh. */
@Service
public class AccountService {

    private static final long STATE_TTL_SECONDS = 600;

    private final AppProperties props;
    private final SocialAccountRepository accounts;
    private final PostTargetRepository targets;
    private final TikTokClient tiktok;
    private final FacebookClient facebook;

    /** OAuth "state" values we issued, mapped to the platform and expiry (CSRF protection). */
    private final Map<String, PendingLogin> pendingLogins = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    private record PendingLogin(Platform platform, Instant expiresAt) {}

    public AccountService(AppProperties props, SocialAccountRepository accounts, PostTargetRepository targets,
            TikTokClient tiktok, FacebookClient facebook) {
        this.props = props;
        this.accounts = accounts;
        this.targets = targets;
        this.tiktok = tiktok;
        this.facebook = facebook;
    }

    public List<AccountDto> list() {
        return accounts.findAllByOrderByPlatformAscDisplayNameAsc().stream().map(AccountDto::of).toList();
    }

    /** Returns the URL the browser should be sent to in order to start connecting an account. */
    @Transactional
    public String startLogin(Platform platform) {
        String slug = platform.name().toLowerCase();
        if (props.demoMode()) {
            connectDemoAccount(platform);
            return props.frontend("/accounts?connected=" + slug);
        }
        boolean configured = platform == Platform.TIKTOK ? props.tiktok().configured()
                : props.facebook().configured();
        if (!configured) {
            return props.frontend("/accounts?error=" + slug + "_not_configured");
        }
        pendingLogins.values().removeIf(p -> p.expiresAt().isBefore(Instant.now()));
        byte[] bytes = new byte[24];
        random.nextBytes(bytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        pendingLogins.put(state, new PendingLogin(platform, Instant.now().plusSeconds(STATE_TTL_SECONDS)));
        String redirectUri = props.redirectUri(slug);
        return platform == Platform.TIKTOK ? tiktok.authorizeUrl(state, redirectUri)
                : facebook.authorizeUrl(state, redirectUri);
    }

    /** Completes the OAuth redirect: verifies state, swaps the code for tokens, saves the account(s). */
    @Transactional
    public void completeLogin(Platform platform, String code, String state) {
        PendingLogin pending = state == null ? null : pendingLogins.remove(state);
        if (pending == null || pending.platform() != platform || pending.expiresAt().isBefore(Instant.now())) {
            throw new PlatformException("The sign-in link expired. Please try connecting again.");
        }
        if (code == null || code.isBlank()) {
            throw new PlatformException("No authorization code was returned.");
        }
        String redirectUri = props.redirectUri(platform.name().toLowerCase());
        if (platform == Platform.TIKTOK) {
            TikTokClient.Tokens tokens = tiktok.exchangeCode(code, redirectUri);
            TikTokClient.UserInfo user = tiktok.userInfo(tokens.accessToken());
            String openId = tokens.openId() != null ? tokens.openId() : user.openId();
            SocialAccount account = upsert(Platform.TIKTOK, openId);
            account.setDisplayName(user.displayName() == null ? "TikTok account" : user.displayName());
            account.setAvatarUrl(user.avatarUrl());
            applyTikTokTokens(account, tokens);
            accounts.save(account);
        } else {
            String userToken = facebook.exchangeCode(code, redirectUri);
            List<FacebookClient.Page> pages = facebook.pages(userToken);
            if (pages.isEmpty()) {
                throw new PlatformException(
                        "No Facebook Pages were shared. Select at least one Page you manage when signing in.");
            }
            for (FacebookClient.Page page : pages) {
                SocialAccount account = upsert(Platform.FACEBOOK, page.id());
                account.setDisplayName(page.name() == null ? "Facebook Page" : page.name());
                account.setAvatarUrl(page.pictureUrl());
                account.setAccessToken(page.accessToken());
                accounts.save(account);
            }
        }
    }

    private SocialAccount upsert(Platform platform, String externalId) {
        return accounts.findByPlatformAndExternalId(platform, externalId).orElseGet(() -> {
            SocialAccount a = new SocialAccount();
            a.setPlatform(platform);
            a.setExternalId(externalId);
            return a;
        });
    }

    private void connectDemoAccount(Platform platform) {
        String externalId = "demo-" + platform.name().toLowerCase();
        SocialAccount account = upsert(platform, externalId);
        account.setDisplayName(platform == Platform.TIKTOK ? "Demo TikTok account" : "Demo Facebook Page");
        account.setDemo(true);
        accounts.save(account);
    }

    private static void applyTikTokTokens(SocialAccount account, TikTokClient.Tokens tokens) {
        Instant now = Instant.now();
        account.setAccessToken(tokens.accessToken());
        account.setAccessTokenExpiresAt(now.plusSeconds(tokens.expiresIn()));
        if (tokens.refreshToken() != null) {
            account.setRefreshToken(tokens.refreshToken());
            account.setRefreshTokenExpiresAt(
                    tokens.refreshExpiresIn() > 0 ? now.plusSeconds(tokens.refreshExpiresIn()) : null);
        }
    }

    /** Returns a usable access token, refreshing TikTok's short-lived (24h) token when needed. */
    @Transactional
    public String freshAccessToken(Long accountId) {
        SocialAccount account = accounts.findById(accountId)
                .orElseThrow(() -> new PlatformException("This account was disconnected."));
        if (account.getPlatform() == Platform.TIKTOK && account.getAccessTokenExpiresAt() != null
                && account.getAccessTokenExpiresAt().isBefore(Instant.now().plusSeconds(300))) {
            if (account.getRefreshToken() == null) {
                throw new PlatformException("TikTok access expired. Reconnect the account.");
            }
            applyTikTokTokens(account, tiktok.refresh(account.getRefreshToken()));
            accounts.save(account);
        }
        if (account.getAccessToken() == null) {
            throw new PlatformException("No access token stored. Reconnect the account.");
        }
        return account.getAccessToken();
    }

    public CreatorInfoDto tiktokCreatorInfo(Long accountId) {
        SocialAccount account = accounts.findById(accountId)
                .orElseThrow(() -> ApiException.notFound("Account not found"));
        if (account.getPlatform() != Platform.TIKTOK) {
            throw ApiException.badRequest("Not a TikTok account");
        }
        if (account.isDemo()) {
            return new CreatorInfoDto(account.getDisplayName(),
                    List.of("PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"), false, false, false, 600);
        }
        TikTokClient.CreatorInfo info = tiktok.creatorInfo(freshAccessToken(accountId));
        return new CreatorInfoDto(info.nickname(), info.privacyLevelOptions(), info.commentDisabled(),
                info.duetDisabled(), info.stitchDisabled(), info.maxVideoPostDurationSec());
    }

    /** Removes the account and its tokens. Past posts keep the account name for history. */
    @Transactional
    public void disconnect(Long accountId) {
        if (!accounts.existsById(accountId)) {
            throw ApiException.notFound("Account not found");
        }
        targets.detachAccount(accountId);
        accounts.deleteById(accountId);
    }
}
