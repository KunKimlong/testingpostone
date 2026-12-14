package com.neakit.dashboard.web;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.neakit.dashboard.config.AppProperties;
import com.neakit.dashboard.model.Platform;
import com.neakit.dashboard.platform.PlatformException;
import com.neakit.dashboard.service.AccountService;
import com.neakit.dashboard.service.ApiException;
import com.neakit.dashboard.web.Dtos.AccountDto;
import com.neakit.dashboard.web.Dtos.ConfigDto;
import com.neakit.dashboard.web.Dtos.CreatorInfoDto;

@RestController
@RequestMapping("/api")
public class AccountController {

    private static final Logger log = LoggerFactory.getLogger(AccountController.class);

    private final AppProperties props;
    private final AccountService accounts;

    public AccountController(AppProperties props, AccountService accounts) {
        this.props = props;
        this.accounts = accounts;
    }

    @GetMapping("/config")
    public ConfigDto config() {
        return new ConfigDto(props.demoMode(), props.tiktok().configured(), props.facebook().configured(),
                props.redirectUri("tiktok"), props.redirectUri("facebook"));
    }

    @GetMapping("/accounts")
    public List<AccountDto> list() {
        return accounts.list();
    }

    @GetMapping("/accounts/{id}/tiktok/creator-info")
    public CreatorInfoDto creatorInfo(@PathVariable Long id) {
        return accounts.tiktokCreatorInfo(id);
    }

    @DeleteMapping("/accounts/{id}")
    public ResponseEntity<Void> disconnect(@PathVariable Long id) {
        accounts.disconnect(id);
        return ResponseEntity.noContent().build();
    }

    /** The dashboard navigates the browser here; we bounce it to TikTok/Facebook's consent screen. */
    @GetMapping("/oauth/{platform}/start")
    public ResponseEntity<Void> start(@PathVariable String platform) {
        return redirect(accounts.startLogin(parse(platform)));
    }

    /** TikTok/Facebook send the browser back here after the user approves (or cancels). */
    @GetMapping("/oauth/{platform}/callback")
    public ResponseEntity<Void> callback(@PathVariable String platform,
            @RequestParam(required = false) String code,
            @RequestParam(required = false) String state,
            @RequestParam(required = false) String error,
            @RequestParam(name = "error_description", required = false) String errorDescription) {
        Platform p = parse(platform);
        String slug = p.name().toLowerCase();
        try {
            if (error != null) {
                throw new PlatformException(errorDescription != null ? errorDescription : error);
            }
            accounts.completeLogin(p, code, state);
            return redirect(props.frontend("/accounts?connected=" + slug));
        } catch (Exception e) {
            log.warn("Connecting {} failed", slug, e);
            String message = e instanceof PlatformException ? e.getMessage() : "Could not connect the account.";
            return redirect(props.frontend("/accounts?error=" + slug + "_failed&message="
                    + URLEncoder.encode(message, StandardCharsets.UTF_8)));
        }
    }

    private static Platform parse(String platform) {
        try {
            return Platform.valueOf(platform.toUpperCase());
        } catch (IllegalArgumentException e) {
            throw ApiException.notFound("Unknown platform");
        }
    }

    private static ResponseEntity<Void> redirect(String url) {
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(url)).build();
    }
}
