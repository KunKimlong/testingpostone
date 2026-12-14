# Neak IT Dashboard

Upload a video once and publish it to TikTok and Facebook at the same time.

- `frontend/` — Next.js dashboard (http://localhost:3210)
- `backend/` — Spring Boot API (http://localhost:8085). Stores the video, then sends it to each
  connected account in the background and tracks the status per platform.

## Run it

Requirements: Node.js 20+ and a JDK 21 (the backend does not run on Java 8).

```powershell
.\dev.ps1
```

This starts both servers in separate windows. If `JAVA_HOME` is not set it looks for a JDK 21 in
`%USERPROFILE%\.jdks`. To start them by hand instead:

```powershell
# terminal 1
cd backend
$env:JAVA_HOME = "C:\path\to\jdk-21"
.\mvnw.cmd spring-boot:run

# terminal 2
cd frontend
npm install
npm run dev
```

Then open http://localhost:3210.

## Try it without real accounts

Copy `backend/.env.example` to `backend/.env`, set `APP_DEMO_MODE=true` and restart the backend.
"Connect" then creates simulated accounts and uploads go through the same steps without anything
being sent to TikTok or Facebook. Set it back to `false` to go live.

## Connect the real platforms

Credentials go in `backend/.env` (never committed). Restart the backend after editing it.
Step-by-step instructions for getting each key and secret are in
[docs/get-credentials.md](docs/get-credentials.md).

The API calls behind each connection (OAuth flow, upload protocol, tokens, limits) and the
backend's own endpoints are documented in [docs/platform-apis.md](docs/platform-apis.md).

### Facebook

1. Create an app at https://developers.facebook.com (type: Business) and add **Facebook Login**.
2. Under Facebook Login > Settings, add the redirect URI
   `http://localhost:8085/api/oauth/facebook/callback`.
3. Put the App ID and App Secret in `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET`.
4. In the dashboard go to Accounts > Facebook > Connect and pick the Pages to publish to.

The app requests `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`. While the
app is in development mode these work for people who have a role on the app; publishing for anyone
else needs Meta's App Review. Videos are published to Pages, not personal profiles (Meta does not
offer an API for personal profiles).

### TikTok

1. Create an app at https://developers.tiktok.com and add **Login Kit** and the
   **Content Posting API** (enable Direct Post).
2. Register the redirect URI `{APP_PUBLIC_URL}/api/oauth/tiktok/callback`. TikTok only accepts
   `https` redirect URIs, so for local development expose the backend through a tunnel and set
   `APP_PUBLIC_URL` to the tunnel address.
3. Put the Client Key and Client Secret in `TIKTOK_CLIENT_KEY` / `TIKTOK_CLIENT_SECRET`.
4. In the dashboard go to Accounts > TikTok > Connect.

Until TikTok has audited the app, every video it posts is restricted to private ("Only me")
visibility, and only accounts added as test users in the sandbox can connect.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8085` | Backend port |
| `APP_FRONTEND_URL` | `http://localhost:3210` | Dashboard origin (CORS, redirects after connecting) |
| `APP_PUBLIC_URL` | `http://localhost:8085` | Public backend address used in OAuth redirect URIs |
| `APP_STORAGE_DIR` | `./data/uploads` | Where uploaded videos are kept |
| `APP_DEMO_MODE` | `false` | Simulated accounts, nothing is posted |
| `FACEBOOK_GRAPH_VERSION` | `v24.0` | Graph API version |
| `NEXT_PUBLIC_API_URL` (frontend) | `http://localhost:8085` | Backend address the dashboard calls |

Data lives in `backend/data/` (H2 database file and uploaded videos).

## Before putting it on a server

The dashboard has no login of its own: anyone who can reach it can publish to the connected
accounts. Access tokens are stored unencrypted in the local database. Keep it on your own machine
or private network, or put it behind authentication first.
