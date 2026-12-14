package com.neakit.dashboard.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        String frontendUrl,
        String publicUrl,
        String storageDir,
        boolean demoMode,
        TikTok tiktok,
        Facebook facebook) {

    public record TikTok(String clientKey, String clientSecret, String scopes) {
        public boolean configured() {
            return hasText(clientKey) && hasText(clientSecret);
        }
    }

    public record Facebook(String appId, String appSecret, String graphVersion, String scopes) {
        public boolean configured() {
            return hasText(appId) && hasText(appSecret);
        }
    }

    public String redirectUri(String platform) {
        return stripTrailingSlash(publicUrl) + "/api/oauth/" + platform + "/callback";
    }

    public String frontend(String path) {
        return stripTrailingSlash(frontendUrl) + path;
    }

    private static String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    private static boolean hasText(String s) {
        return s != null && !s.isBlank();
    }
}
