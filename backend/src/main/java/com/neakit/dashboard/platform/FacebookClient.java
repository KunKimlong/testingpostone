package com.neakit.dashboard.platform;

import static com.neakit.dashboard.platform.Http.JSON_MAP;
import static com.neakit.dashboard.platform.Http.map;
import static com.neakit.dashboard.platform.Http.num;
import static com.neakit.dashboard.platform.Http.str;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import com.neakit.dashboard.config.AppProperties;

/** Facebook Login and Page video publishing (Graph API resumable upload). */
@Component
public class FacebookClient {

    private final AppProperties.Facebook cfg;
    private final RestClient http = Http.client("Facebook");

    public FacebookClient(AppProperties props) {
        this.cfg = props.facebook();
    }

    public record Page(String id, String name, String accessToken, String pictureUrl) {}

    public record UploadSession(String sessionId, String videoId, long startOffset, long endOffset) {}

    public record Offsets(long startOffset, long endOffset) {}

    public record VideoStatus(String status, String permalink) {}

    private String graph(String path) {
        return "https://graph.facebook.com/" + cfg.graphVersion() + path;
    }

    private String graphVideo(String path) {
        return "https://graph-video.facebook.com/" + cfg.graphVersion() + path;
    }

    public String authorizeUrl(String state, String redirectUri) {
        return UriComponentsBuilder
                .fromUriString("https://www.facebook.com/" + cfg.graphVersion() + "/dialog/oauth")
                .queryParam("client_id", cfg.appId())
                .queryParam("redirect_uri", redirectUri)
                .queryParam("state", state)
                .queryParam("scope", cfg.scopes())
                .queryParam("response_type", "code")
                .encode()
                .toUriString();
    }

    /** Exchanges the login code for a long-lived user token. */
    public String exchangeCode(String code, String redirectUri) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", cfg.appId());
        form.add("client_secret", cfg.appSecret());
        form.add("redirect_uri", redirectUri);
        form.add("code", code);
        String shortLived = accessToken(form);

        // Page tokens derived from a long-lived user token do not expire.
        MultiValueMap<String, String> exchange = new LinkedMultiValueMap<>();
        exchange.add("grant_type", "fb_exchange_token");
        exchange.add("client_id", cfg.appId());
        exchange.add("client_secret", cfg.appSecret());
        exchange.add("fb_exchange_token", shortLived);
        return accessToken(exchange);
    }

    private String accessToken(MultiValueMap<String, String> form) {
        Map<String, Object> body = http.get()
                .uri(UriComponentsBuilder.fromUriString(graph("/oauth/access_token"))
                        .queryParams(form)
                        .encode()
                        .build()
                        .toUri())
                .retrieve()
                .body(JSON_MAP);
        String token = body == null ? null : str(body.get("access_token"));
        if (token == null) {
            throw new PlatformException("Facebook sign-in failed: no access token returned");
        }
        return token;
    }

    /** The Pages this user manages, each with its own Page access token. */
    public List<Page> pages(String userToken) {
        List<Page> pages = new ArrayList<>();
        String url = graph("/me/accounts?fields=id,name,access_token,picture&limit=100");
        Map<String, Object> body = http.get()
                .uri(url)
                .headers(h -> h.setBearerAuth(userToken))
                .retrieve()
                .body(JSON_MAP);
        if (body != null && body.get("data") instanceof List<?> list) {
            for (Object item : list) {
                Map<String, Object> p = map(item);
                String picture = str(map(map(p.get("picture")).get("data")).get("url"));
                pages.add(new Page(str(p.get("id")), str(p.get("name")), str(p.get("access_token")), picture));
            }
        }
        return pages;
    }

    public UploadSession startUpload(String pageId, String pageToken, long fileSize) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("upload_phase", "start");
        form.add("file_size", String.valueOf(fileSize));
        Map<String, Object> body = postVideo(pageId, pageToken, form);
        String session = str(body.get("upload_session_id"));
        if (session == null) {
            throw new PlatformException("Facebook did not start an upload session");
        }
        return new UploadSession(session, str(body.get("video_id")),
                num(body.get("start_offset"), 0), num(body.get("end_offset"), 0));
    }

    public Offsets transferChunk(String pageId, String pageToken, String sessionId, long startOffset,
            byte[] chunk) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("upload_phase", "transfer");
        form.add("upload_session_id", sessionId);
        form.add("start_offset", String.valueOf(startOffset));
        form.add("video_file_chunk", new ByteArrayResource(chunk) {
            @Override
            public String getFilename() {
                return "chunk";
            }
        });
        Map<String, Object> body = postVideo(pageId, pageToken, form);
        return new Offsets(num(body.get("start_offset"), -1), num(body.get("end_offset"), -1));
    }

    public void finishUpload(String pageId, String pageToken, String sessionId, String title,
            String description) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("upload_phase", "finish");
        form.add("upload_session_id", sessionId);
        if (title != null && !title.isBlank()) {
            form.add("title", title);
        }
        if (description != null && !description.isBlank()) {
            form.add("description", description);
        }
        postVideo(pageId, pageToken, form);
    }

    private Map<String, Object> postVideo(String pageId, String pageToken, MultiValueMap<String, Object> form) {
        Map<String, Object> body = http.post()
                .uri(graphVideo("/" + pageId + "/videos"))
                .headers(h -> h.setBearerAuth(pageToken))
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(form)
                .retrieve()
                .body(JSON_MAP);
        return body == null ? Map.of() : body;
    }

    public VideoStatus videoStatus(String videoId, String pageToken) {
        Map<String, Object> body = http.get()
                .uri(graph("/" + videoId + "?fields=status,permalink_url"))
                .headers(h -> h.setBearerAuth(pageToken))
                .retrieve()
                .body(JSON_MAP);
        if (body == null) {
            return new VideoStatus(null, null);
        }
        String permalink = str(body.get("permalink_url"));
        if (permalink != null && permalink.startsWith("/")) {
            permalink = "https://www.facebook.com" + permalink;
        }
        return new VideoStatus(str(map(body.get("status")).get("video_status")), permalink);
    }
}
