package com.neakit.dashboard.web;

import java.time.Instant;
import java.util.List;

import com.neakit.dashboard.model.Platform;
import com.neakit.dashboard.model.Post;
import com.neakit.dashboard.model.PostTarget;
import com.neakit.dashboard.model.SocialAccount;
import com.neakit.dashboard.model.TargetStatus;

/** JSON shapes exchanged with the dashboard. Tokens never leave the backend. */
public final class Dtos {

    private Dtos() {}

    public record ConfigDto(boolean demoMode, boolean tiktokConfigured, boolean facebookConfigured,
            String tiktokRedirectUri, String facebookRedirectUri) {}

    public record AccountDto(Long id, Platform platform, String displayName, String avatarUrl, boolean demo,
            Instant connectedAt) {
        public static AccountDto of(SocialAccount a) {
            return new AccountDto(a.getId(), a.getPlatform(), a.getDisplayName(), a.getAvatarUrl(), a.isDemo(),
                    a.getConnectedAt());
        }
    }

    public record CreatorInfoDto(String nickname, List<String> privacyLevelOptions, boolean commentDisabled,
            boolean duetDisabled, boolean stitchDisabled, long maxVideoPostDurationSec) {}

    /** One destination chosen in the upload form. TikTok fields are ignored for Facebook. */
    public record TargetRequest(Long accountId, String privacyLevel, Boolean disableComment,
            Boolean disableDuet, Boolean disableStitch) {}

    public record TargetDto(Long id, Platform platform, Long accountId, String accountName, TargetStatus status,
            int progress, String externalId, String permalink, String errorMessage, String privacyLevel,
            Instant updatedAt) {
        public static TargetDto of(PostTarget t) {
            return new TargetDto(t.getId(), t.getPlatform(),
                    t.getAccount() == null ? null : t.getAccount().getId(), t.getAccountName(), t.getStatus(),
                    t.getProgress(), t.getExternalId(), t.getPermalink(), t.getErrorMessage(),
                    t.getPrivacyLevel(), t.getUpdatedAt());
        }
    }

    public record PostDto(Long id, String title, String caption, String originalFilename, long fileSize,
            String contentType, Instant createdAt, List<TargetDto> targets) {
        public static PostDto of(Post p) {
            return new PostDto(p.getId(), p.getTitle(), p.getCaption(), p.getOriginalFilename(), p.getFileSize(),
                    p.getContentType(), p.getCreatedAt(), p.getTargets().stream().map(TargetDto::of).toList());
        }
    }

    public record DayStat(String date, long tiktok, long facebook) {}

    public record StatsDto(long posts, long published, long failed, long inProgress, long accounts,
            List<DayStat> daily) {}

    public record ErrorDto(String message) {}
}
