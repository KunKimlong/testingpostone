# Connecting to TikTok and Facebook

How the backend talks to each platform: the sign-in (OAuth) flow, the publishing calls, how tokens
are kept, and what can go wrong. Code lives in `backend/src/main/java/com/neakit/dashboard/`:

| Concern | File |
| --- | --- |
| TikTok HTTP calls | `platform/TikTokClient.java` |
| Facebook HTTP calls | `platform/FacebookClient.java` |
| OAuth flow, token storage and refresh | `service/AccountService.java` |
| Upload and status polling per destination | `service/PublishService.java` |
| REST endpoints the dashboard calls | `web/AccountController.java`, `web/PostController.java` |

Setup steps (creating the developer apps, where to put the keys) are in the [README](../README.md).

## Overview

```
Dashboard (Next.js)            Backend (Spring Boot)                 Platform
      |  GET /api/oauth/{p}/start      |                                 |
      |------------------------------->|  302 to consent screen          |
      |<-------------------------------|-------------------------------->|
      |                                |  GET /api/oauth/{p}/callback    |
      |                                |<--------------- code, state ----|
      |                                |  exchange code for tokens ----->|
      |  302 /accounts?connected={p}   |  save account + tokens          |
      |<-------------------------------|                                 |
      |  POST /api/posts (video)       |                                 |
      |------------------------------->|  store file, queue one job      |
      |  200 post (targets PENDING)    |  per selected account           |
      |<-------------------------------|  upload in chunks ------------->|
      |  GET /api/posts/{id} (polling) |  poll processing status ------->|
      |------------------------------->|                                 |
```

`{p}` is `tiktok` or `facebook`. Each destination of a post is a *target* with its own status:
`PENDING` → `UPLOADING` → `PROCESSING` → `PUBLISHED`, or `FAILED` with an error message.

Redirect URIs sent to the platforms are built from `APP_PUBLIC_URL`:

- `{APP_PUBLIC_URL}/api/oauth/tiktok/callback`
- `{APP_PUBLIC_URL}/api/oauth/facebook/callback`

They must match what is registered in each developer console exactly.

### OAuth `state`

`GET /api/oauth/{p}/start` generates a random 24-byte `state`, keeps it in memory for 10 minutes
and sends it to the platform. The callback rejects a missing, unknown, expired or wrong-platform
`state`. Because the values are held in memory, a sign-in started before a backend restart has to
be started again.

---

## TikTok

Base URL: `https://open.tiktokapis.com/v2`. Products needed on the app: **Login Kit** and
**Content Posting API** with Direct Post enabled.

### Scopes

| Scope | Used for |
| --- | --- |
| `user.info.basic` | Display name and avatar of the connected account |
| `video.publish` | Posting videos directly to the profile |

Override with `TIKTOK_SCOPES` (comma-separated).

### 1. Authorize

The browser is redirected to:

```
GET https://www.tiktok.com/v2/auth/authorize/
    ?client_key={TIKTOK_CLIENT_KEY}
    &scope=user.info.basic,video.publish
    &response_type=code
    &redirect_uri={APP_PUBLIC_URL}/api/oauth/tiktok/callback
    &state={state}
```

TikTok redirects back with `code` and `state`, or with `error` and `error_description` if the
user cancelled.

### 2. Exchange the code for tokens

```
POST /oauth/token/
Content-Type: application/x-www-form-urlencoded

client_key=...&client_secret=...&code=...&grant_type=authorization_code&redirect_uri=...
```

Response fields used: `access_token`, `expires_in` (24 hours), `refresh_token`,
`refresh_expires_in` (365 days), `open_id`. A failure comes back as HTTP 200 with `error` and
`error_description` instead of `access_token`.

### 3. Read the profile

```
GET /user/info/?fields=open_id,display_name,avatar_url
Authorization: Bearer {access_token}
```

The account is stored under its `open_id`; connecting the same account again updates the existing
row rather than adding a second one.

### 4. Refresh the access token

Before every publish, if the access token expires within 5 minutes:

```
POST /oauth/token/
client_key=...&client_secret=...&grant_type=refresh_token&refresh_token=...
```

The new access token (and the new refresh token, if one is returned) replaces the stored one. If
the refresh token itself has expired the target fails with "Reconnect the account".

### 5. Query creator info

TikTok requires this before each post; the upload form calls it when a TikTok account is ticked.

```
POST /post/publish/creator_info/query/
Authorization: Bearer {access_token}
```

Fields used: `privacy_level_options` (the only privacy values the post may use),
`comment_disabled`, `duet_disabled`, `stitch_disabled`, `max_video_post_duration_sec`,
`creator_nickname`. The form offers exactly the returned privacy options and has no default, as
TikTok's guidelines require.

### 6. Start a direct post

```
POST /post/publish/video/init/
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "post_info": {
    "title": "caption, up to 2200 characters",
    "privacy_level": "SELF_ONLY",
    "disable_comment": false,
    "disable_duet": false,
    "disable_stitch": false
  },
  "source_info": {
    "source": "FILE_UPLOAD",
    "video_size": 52428800,
    "chunk_size": 10485760,
    "total_chunk_count": 5
  }
}
```

Returns `data.publish_id` and `data.upload_url`.

Chunking rules applied by `PublishService`:

- Chunk size is 10 MB (TikTok allows 5–64 MB per chunk).
- A file smaller than 10 MB is sent as a single chunk of its full size.
- `total_chunk_count = floor(video_size / chunk_size)`; the last chunk carries the remainder, so
  it is between 10 and 20 MB (TikTok allows a final chunk of up to 128 MB).

### 7. Upload the chunks

Each chunk, in order:

```
PUT {upload_url}
Content-Type: video/mp4            (or video/quicktime, video/webm)
Content-Range: bytes {first}-{last}/{video_size}

<chunk bytes>
```

TikTok answers `206` for intermediate chunks and `201` for the last one. The target's progress
percentage is updated after every chunk.

### 8. Poll the result

Every 5 seconds, for up to 30 minutes:

```
POST /post/publish/status/fetch/
Authorization: Bearer {access_token}

{ "publish_id": "..." }
```

| `data.status` | Meaning here |
| --- | --- |
| `PROCESSING_UPLOAD`, `PROCESSING_DOWNLOAD` | Keep polling (`PROCESSING`) |
| `PUBLISH_COMPLETE` | Target becomes `PUBLISHED`; the post id is stored when TikTok returns it |
| `FAILED` | Target becomes `FAILED` with `data.fail_reason` |

### Error format

Content Posting responses wrap everything as `{ "data": {...}, "error": { "code", "message",
"log_id" } }`. Any `error.code` other than `ok` is treated as a failure and shown on the target.

### Restrictions to know

- **Unaudited apps** can only post with `SELF_ONLY` privacy, and only for accounts listed as
  sandbox test users. Public posting needs TikTok's app audit.
- **Redirect URIs must be `https`.** For local development, expose the backend through a tunnel
  and set `APP_PUBLIC_URL` to the tunnel address.
- Accepted containers: MP4, MOV, WebM. Maximum length is per creator
  (`max_video_post_duration_sec`).
- TikTok limits how many posts an account can make through the API per day.

---

## Facebook

Hosts: `https://graph.facebook.com/{version}` for most calls and
`https://graph-video.facebook.com/{version}` for video upload. The version comes from
`FACEBOOK_GRAPH_VERSION` (default `v24.0`). Product needed on the app: **Facebook Login**.

Videos are published to **Pages**. Meta has no API for posting to a personal profile.

### Permissions

| Permission | Used for |
| --- | --- |
| `pages_show_list` | Listing the Pages the person manages |
| `pages_read_engagement` | Reading Page details and the published video's link |
| `pages_manage_posts` | Publishing videos to the Page |

Override with `FACEBOOK_SCOPES` (comma-separated).

### 1. Authorize

```
GET https://www.facebook.com/{version}/dialog/oauth
    ?client_id={FACEBOOK_APP_ID}
    &redirect_uri={APP_PUBLIC_URL}/api/oauth/facebook/callback
    &state={state}
    &scope=pages_show_list,pages_read_engagement,pages_manage_posts
    &response_type=code
```

In the dialog the person chooses which Pages to share. Facebook redirects back with `code` and
`state`, or `error` and `error_description`.

### 2. Exchange the code, then get a long-lived token

```
GET /oauth/access_token?client_id=...&client_secret=...&redirect_uri=...&code=...
GET /oauth/access_token?grant_type=fb_exchange_token&client_id=...&client_secret=...
                       &fb_exchange_token={short-lived user token}
```

The first call returns a short-lived user token (about an hour), the second a long-lived one
(about 60 days). The user token is only used for the next step and is not stored.

### 3. List the Pages

```
GET /me/accounts?fields=id,name,access_token,picture&limit=100
Authorization: Bearer {long-lived user token}
```

Every Page returned becomes its own connected account, stored under its Page `id` with its
**Page access token**. Page tokens obtained from a long-lived user token do not expire, so there
is no refresh step. If no Pages come back, connecting fails with a message asking to select at
least one Page.

### 4. Upload the video (resumable)

All three phases post to the same endpoint with the Page token:

```
POST https://graph-video.facebook.com/{version}/{page-id}/videos
Authorization: Bearer {page access token}
Content-Type: multipart/form-data
```

**Start**

```
upload_phase=start
file_size={bytes}
```

Returns `upload_session_id`, `video_id`, `start_offset`, `end_offset`.

**Transfer** — repeated until `start_offset` equals `end_offset`:

```
upload_phase=transfer
upload_session_id=...
start_offset={start_offset}
video_file_chunk=<bytes start_offset .. end_offset-1>
```

Each response gives the next `start_offset` and `end_offset`; Facebook decides the chunk size.
Progress is updated after every chunk. An offset that moves backwards fails the target.

**Finish**

```
upload_phase=finish
upload_session_id=...
title={optional title}
description={caption}
```

### 5. Poll the result

Every 5 seconds, for up to 30 minutes:

```
GET /{video-id}?fields=status,permalink_url
Authorization: Bearer {page access token}
```

| `status.video_status` | Meaning here |
| --- | --- |
| `processing` (or anything else) | Keep polling (`PROCESSING`) |
| `ready` | Target becomes `PUBLISHED`; `permalink_url` is stored as the "View" link |
| `error` | Target becomes `FAILED` |

### Error format

Graph API errors are HTTP 4xx/5xx with `{ "error": { "message", "type", "code", ... } }`. The
status code and the start of the body are shown on the failed target.

### Restrictions to know

- While the app is in **development mode**, the permissions only work for people with a role on
  the app (admin, developer, tester). Anyone else needs Meta's App Review for the three
  permissions above.
- A Page token stops working if the person changes their Facebook password, removes the app, or
  loses their role on the Page. Reconnect to fix it.
- Graph API versions are retired about two years after release; update
  `FACEBOOK_GRAPH_VERSION` before the configured one expires.

---

## Shared behaviour

**Failures.** Any platform error marks only that target `FAILED`; the other destinations of the
same post carry on. A failed target can be retried from the dashboard, which re-uploads the
stored file from the start.

**Timeouts.** HTTP calls use a 20-second connect timeout and a 10-minute read timeout (a single
chunk can be slow on a weak uplink). If a platform is still processing after 30 minutes the
target is marked `FAILED` with a note to check the platform before retrying, so a slow video is
not posted twice.

**Restarts.** On startup, targets that were `PROCESSING` resume polling with their stored
publish/video id. Targets that were `PENDING` or `UPLOADING` are marked `FAILED` ("Interrupted by
a server restart") and can be retried.

**Disconnecting.** Removing an account deletes its tokens from the database. It does not revoke
the app's access on the platform; do that in TikTok's or Facebook's own app settings.

**Token storage.** Tokens are stored unencrypted in the H2 database under `backend/data/` and are
never sent to the dashboard.

**Demo mode.** With `APP_DEMO_MODE=true`, connecting creates simulated accounts and none of the
calls in this document are made.

---

## Backend endpoints

What the dashboard calls. All paths are relative to the backend (`http://localhost:8085`).
Errors are `{ "message": "..." }` with a 4xx/5xx status.

### Accounts and sign-in

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/config` | Demo mode flag, whether each platform has credentials, the redirect URIs to register |
| `GET` | `/api/oauth/{tiktok\|facebook}/start` | Redirects the browser to the platform's consent screen |
| `GET` | `/api/oauth/{tiktok\|facebook}/callback` | Platform redirect target; ends with a redirect to `/accounts?connected=...` or `/accounts?error=...&message=...` on the dashboard |
| `GET` | `/api/accounts` | Connected accounts (no tokens) |
| `GET` | `/api/accounts/{id}/tiktok/creator-info` | Privacy options and interaction settings for a TikTok account |
| `DELETE` | `/api/accounts/{id}` | Disconnect an account |

### Posts

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/posts` | Upload one video and queue it for the chosen accounts |
| `GET` | `/api/posts?limit=100` | Latest posts with the status of every target (max 200) |
| `GET` | `/api/posts/{id}` | One post |
| `GET` | `/api/posts/{id}/video` | The stored video file (supports `Range`) |
| `POST` | `/api/posts/{id}/targets/{targetId}/retry` | Re-queue a failed target |
| `DELETE` | `/api/posts/{id}` | Remove the post and its file from the dashboard (not from the platforms); refused while it is publishing |
| `GET` | `/api/stats` | Totals and published-per-day counts for the last 14 days |

`POST /api/posts` is `multipart/form-data`:

| Part | Type | Notes |
| --- | --- | --- |
| `file` | video file | Required, `video/*`, up to 4 GB |
| `targets` | `application/json` | Required, array described below |
| `caption` | text | Optional, up to 2,200 characters. TikTok caption and Facebook description |
| `title` | text | Optional, up to 255 characters. Facebook only |

```json
[
  { "accountId": 1, "privacyLevel": "SELF_ONLY", "disableComment": false, "disableDuet": false, "disableStitch": false },
  { "accountId": 2 }
]
```

The privacy and `disable*` fields apply to TikTok accounts and are ignored for Facebook Pages.
When several videos are selected in the dashboard, it sends one such request per video.

Example:

```bash
curl -F "file=@clip.mp4;type=video/mp4" \
     -F 'targets=[{"accountId":1,"privacyLevel":"SELF_ONLY"},{"accountId":2}];type=application/json' \
     -F "caption=Hello" \
     http://localhost:8085/api/posts
```

## Official references

- TikTok Login Kit: https://developers.tiktok.com/doc/login-kit-web
- TikTok Content Posting API: https://developers.tiktok.com/doc/content-posting-api-get-started
- Facebook Login (manual flow): https://developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow
- Facebook Page access tokens: https://developers.facebook.com/docs/pages/access-tokens
- Facebook Video API: https://developers.facebook.com/docs/video-api/guides/publishing
