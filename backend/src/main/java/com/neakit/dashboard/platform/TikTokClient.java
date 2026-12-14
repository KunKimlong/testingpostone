package com.neakit.dashboard.platform;

import static com.neakit.dashboard.platform.Http.JSON_MAP;
import static com.neakit.dashboard.platform.Http.bool;
import static com.neakit.dashboard.platform.Http.map;
import static com.neakit.dashboard.platform.Http.num;
import static com.neakit.dashboard.platform.Http.str;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import com.neakit.dashboard.config.AppProperties;

/** TikTok Login Kit (OAuth v2) and Content Posting API (direct post, FILE_UPLOAD). */
@Component
public class TikTokClient {

    private static final String API = "https://open.tiktokapis.com/v2";

    private final AppProperties.TikTok cfg;
    private final RestClient http = Http.client("TikTok");

    public TikTokClient(AppProperties props) {
        this.cfg = props.tiktok();
    }

    public record Tokens(String accessToken, String refreshToken, long expiresIn, long refreshExpiresIn,
            String openId) {}

    public record UserInfo(String openId, String displayName, String avatarUrl) {}

    public record CreatorInfo(String nickname, List<String> privacyLevelOptions, boolean commentDisabled,
            boolean duetDisabled, boolean stitchDisabled, long maxVideoPostDurationSec) {}

    public record InitResult(String publishId, String uploadUrl) {}

    public record PublishStatus(String status, String failReason, String postId) {}

    public String authorizeUrl(String state, String redirectUri) {
        return UriComponentsBuilder.fromUriString("https://www.tiktok.com/v2/auth/authorize/")
                .queryParam("client_key", cfg.clientKey())
                .queryParam("scope", cfg.scopes())
                .queryParam("response_type", "code")
                .queryParam("redirect_uri", redirectUri)
                .queryParam("state", state)
                .encode()
                .toUriString();
    }

    public Tokens exchangeCode(String code, String redirectUri) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "authorization_code");
        form.add("code", code);
        form.add("redirect_uri", redirectUri);
        return token(form);
    }

    public Tokens refresh(String refreshToken) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "refresh_token");
        form.add("refresh_token", refreshToken);
        return token(form);
    }

    private Tokens token(MultiValueMap<String, String> form) {
        form.add("client_key", cfg.clientKey());
        form.add("client_secret", cfg.clientSecret());
        Map<String, Object> body = http.post()
                .uri(API + "/oauth/token/")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(JSON_MAP);
        if (body == null || body.get("access_token") == null) {
            String detail = body == null ? "empty response"
                    : str(body.getOrDefault("error_description", body.get("error")));
            throw new PlatformException("TikTok sign-in failed: " + detail);
        }
        return new Tokens(str(body.get("access_token")), str(body.get("refresh_token")),
                num(body.get("expires_in"), 86400), num(body.get("refresh_expires_in"), 0),
                str(body.get("open_id")));
    }

    public UserInfo userInfo(String accessToken) {
        Map<String, Object> body = http.get()
                .uri(API + "/user/info/?fields=open_id,display_name,avatar_url")
                .headers(h -> h.setBearerAuth(accessToken))
                .retrieve()
                .body(JSON_MAP);
        Map<String, Object> user = map(data(body).get("user"));
        return new UserInfo(str(user.get("open_id")), str(user.get("display_name")), str(user.get("avatar_url")));
    }

    /** TikTok requires querying this before each post; it lists the privacy levels the creator may use. */
    public CreatorInfo creatorInfo(String accessToken) {
        Map<String, Object> body = http.post()
                .uri(API + "/post/publish/creator_info/query/")
                .headers(h -> h.setBearerAuth(accessToken))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of())
                .retrieve()
                .body(JSON_MAP);
        Map<String, Object> d = data(body);
        List<String> options = d.get("privacy_level_options") instanceof List<?> l
                ? l.stream().map(String::valueOf).toList()
                : List.of();
        return new CreatorInfo(str(d.get("creator_nickname")), options, bool(d.get("comment_disabled")),
                bool(d.get("duet_disabled")), bool(d.get("stitch_disabled")),
                num(d.get("max_video_post_duration_sec"), 0));
    }

    public InitResult initDirectPost(String accessToken, String caption, String privacyLevel,
            boolean disableComment, boolean disableDuet, boolean disableStitch,
            long videoSize, long chunkSize, long totalChunkCount) {
        Map<String, Object> postInfo = new LinkedHashMap<>();
        postInfo.put("title", caption == null ? "" : caption);
        postInfo.put("privacy_level", privacyLevel);
        postInfo.put("disable_comment", disableComment);
        postInfo.put("disable_duet", disableDuet);
        postInfo.put("disable_stitch", disableStitch);

        Map<String, Object> sourceInfo = new LinkedHashMap<>();
        sourceInfo.put("source", "FILE_UPLOAD");
        sourceInfo.put("video_size", videoSize);
        sourceInfo.put("chunk_size", chunkSize);
        sourceInfo.put("total_chunk_count", totalChunkCount);

        Map<String, Object> body = http.post()
                .uri(API + "/post/publish/video/init/")
                .headers(h -> h.setBearerAuth(accessToken))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("post_info", postInfo, "source_info", sourceInfo))
                .retrieve()
                .body(JSON_MAP);
        Map<String, Object> d = data(body);
        String publishId = str(d.get("publish_id"));
        String uploadUrl = str(d.get("upload_url"));
        if (publishId == null || uploadUrl == null) {
            throw new PlatformException("TikTok did not return an upload URL");
        }
        return new InitResult(publishId, uploadUrl);
    }

    public void uploadChunk(String uploadUrl, byte[] chunk, long firstByte, long totalSize, String contentType) {
        long lastByte = firstByte + chunk.length - 1;
        http.put()
                .uri(URI.create(uploadUrl))
                .contentType(MediaType.parseMediaType(contentType))
                .header("Content-Range", "bytes " + firstByte + "-" + lastByte + "/" + totalSize)
                .body(chunk)
                .retrieve()
                .toBodilessEntity();
    }

    public PublishStatus fetchStatus(String accessToken, String publishId) {
        Map<String, Object> body = http.post()
                .uri(API + "/post/publish/status/fetch/")
                .headers(h -> h.setBearerAuth(accessToken))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("publish_id", publishId))
                .retrieve()
                .body(JSON_MAP);
        Map<String, Object> d = data(body);
        String postId = null;
        // The field name is misspelled in TikTok's API; accept the corrected spelling too.
        Object ids = d.containsKey("publicaly_available_post_id")
                ? d.get("publicaly_available_post_id")
                : d.get("publicly_available_post_id");
        if (ids instanceof List<?> l && !l.isEmpty()) {
            postId = String.valueOf(l.get(0));
        }
        return new PublishStatus(str(d.get("status")), str(d.get("fail_reason")), postId);
    }

    /** Unwraps {data, error}; TikTok reports failures as error.code != "ok". */
    private static Map<String, Object> data(Map<String, Object> body) {
        if (body == null) {
            throw new PlatformException("TikTok returned an empty response");
        }
        Map<String, Object> error = map(body.get("error"));
        String code = str(error.get("code"));
        if (code != null && !"ok".equalsIgnoreCase(code)) {
            throw new PlatformException("TikTok error " + code + ": " + str(error.get("message")));
        }
        return map(body.get("data"));
    }
}
