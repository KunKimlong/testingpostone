# Getting the TikTok and Facebook credentials

This guide shows where to get the four values the backend needs, and links the official
documentation confirming that each platform allows posting videos through its API.

| Platform | Values | Where they go |
| --- | --- | --- |
| TikTok | Client Key, Client Secret | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` |
| Facebook | App ID, App Secret | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` |

Put them in `backend/.env` (copy it from `backend/.env.example`), then restart the backend.
Never commit `.env` or share the secrets. If a secret leaks, reset it in the developer portal.

> The developer portals change their menus from time to time. If a label below doesn't match
> exactly, look for the closest equivalent.

---

## Before you start: the redirect URIs

Both platforms send the user back to the backend after they sign in. You register these addresses
in each portal:

| Platform | Redirect URI |
| --- | --- |
| TikTok | `{APP_PUBLIC_URL}/api/oauth/tiktok/callback` |
| Facebook | `{APP_PUBLIC_URL}/api/oauth/facebook/callback` |

`APP_PUBLIC_URL` defaults to `http://localhost:8085`.

**TikTok only accepts `https` addresses.** For local testing, expose the backend through a tunnel
such as ngrok or Cloudflare Tunnel. Set `APP_PUBLIC_URL` to the tunnel address, for example
`https://abc123.ngrok-free.app`, and register
`https://abc123.ngrok-free.app/api/oauth/tiktok/callback`.

---

## TikTok: Client Key and Client Secret

### 1. Create a developer account and an app

1. Go to https://developers.tiktok.com and log in with a TikTok account.
2. Open **Manage apps** and click **Connect an app** (or **Create app**).
3. Fill in the app details: icon, name, category and description.
4. Add your **Terms of Service URL** and **Privacy Policy URL**. TikTok requires both before
   the app can be submitted for review.

### 2. Add the products

On the app page, click **Add products** and add:

- **Login Kit**: lets the user sign in and authorize your app.
- **Content Posting API**: then turn on **Direct Post**. This app posts with Direct Post,
  not as a draft to the user's inbox.

### 3. Set the scopes

Make sure the app has these scopes. They match the backend's default `TIKTOK_SCOPES`.

| Scope | Why |
| --- | --- |
| `user.info.basic` | Shows the account's name and avatar in the dashboard |
| `video.publish` | Posts videos directly to the profile |

### 4. Register the redirect URI

Under **Login Kit**, add the `https` redirect URI from the table above.

### 5. Copy the Client Key and Client Secret

Both are shown at the top of the app page, under **App details** or **Credentials**. Click the
eye or copy icon to reveal the secret.

```env
TIKTOK_CLIENT_KEY=your_client_key
TIKTOK_CLIENT_SECRET=your_client_secret
APP_PUBLIC_URL=https://your-tunnel-address
```

### 6. Test before the audit (Sandbox)

Until TikTok audits the app:

- Only accounts added as **target or test users** in the app's **Sandbox** can connect. Add
  your own TikTok account there.
- Every post is **private ("Only me")**, whatever visibility you choose.
- Only a few users can post through the app in a 24-hour window.

To post publicly, submit the app for **audit** under the Content Posting API. TikTok checks that
your posting screen follows its Content Sharing Guidelines. For example, the user must see the
account name, choose the privacy level and agree before posting. Passing the general app review
is not the same as passing this audit.

---

## Facebook: App ID and App Secret

### 1. Create a developer account and an app

1. Go to https://developers.facebook.com and log in. Register as a developer if asked.
2. Click **My Apps**, then **Create App**.
3. Choose the **Business** type, or the use case for managing Pages if the new dashboard asks
   for a use case. Give the app a name and contact email.

### 2. Add Facebook Login

1. In the left sidebar, click **Add product**, then **Facebook Login** and **Set up**.
2. Open **Facebook Login > Settings**.
3. Under **Valid OAuth Redirect URIs**, add
   `http://localhost:8085/api/oauth/facebook/callback`, or your `APP_PUBLIC_URL` equivalent.
   Then click **Save**.

### 3. Copy the App ID and App Secret

1. Go to **App settings > Basic**.
2. The **App ID** is shown at the top of the page.
3. Next to **App Secret**, click **Show** and enter your Facebook password.

```env
FACEBOOK_APP_ID=your_app_id
FACEBOOK_APP_SECRET=your_app_secret
FACEBOOK_GRAPH_VERSION=v24.0
```

### 4. Permissions the app asks for

These match the backend's default `FACEBOOK_SCOPES`:

| Permission | Why |
| --- | --- |
| `pages_show_list` | Lists the Pages the person manages |
| `pages_read_engagement` | Reads Page details and the published video's link |
| `pages_manage_posts` | Publishes videos to the Page |

If Meta returns a permission error when posting a video, also add `publish_video`. One of Meta's
guides lists it for video posts. To do this, set
`FACEBOOK_SCOPES=pages_show_list,pages_read_engagement,pages_manage_posts,publish_video`.

### 5. Test before App Review (development mode)

- While the app is in **development mode**, only people with a role on the app can connect:
  admin, developer or tester. Add people under **App Roles > Roles**.
- The person connecting must be allowed to **create content on the Page**.
- To let anyone else use it, submit the permissions above for **App Review**, then switch the
  app to **Live**. Meta also requires a Privacy Policy URL in **App settings > Basic**.

### What Facebook does not allow

- **Personal profiles:** Meta removed the `publish_actions` permission in 2018 and offers no
  replacement. Videos can only be published to **Pages**.
- **Groups:** posting to Groups was removed with Graph API v19.0 in January 2024.

---

## Official documentation: posting is allowed

### TikTok

| Document | What it confirms |
| --- | --- |
| [Content Posting API – Get started](https://developers.tiktok.com/doc/content-posting-api-get-started) | Apps can post videos to a creator's TikTok account after the creator authorizes them with `video.publish` |
| [Content Posting API – Direct Post reference](https://developers.tiktok.com/doc/content-posting-api-reference-direct-post) | The endpoints that publish a video directly to the profile |
| [Content Posting API product page](https://developers.tiktok.com/products/content-posting-api) | Overview of the posting product |
| [Effortless sharing with Direct Post (TikTok blog)](https://developers.tiktok.com/blog/effortless-sharing-with-direct-post) | TikTok's announcement of Direct Post |
| [Content Sharing Guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines) | Limits for unaudited apps (private posts only, user cap) and what the audit checks |
| [Login Kit for Web](https://developers.tiktok.com/doc/login-kit-web) | The sign-in flow that gives the app its access token |

### Facebook

| Document | What it confirms |
| --- | --- |
| [Video API – Publishing](https://developers.facebook.com/docs/video-api/guides/publishing) | Videos are published with `POST /{page-id}/videos` and a Page access token |
| [Video API – Overview](https://developers.facebook.com/docs/video-api/overview) | Publishing on a Page needs `pages_show_list`, `pages_read_engagement` and `pages_manage_posts` |
| [Pages API – Posts](https://developers.facebook.com/docs/pages-api/posts) | Apps use Facebook Login to get the permissions and a Page access token, then publish posts to the Page |
| [Page /videos reference](https://developers.facebook.com/docs/graph-api/reference/page/videos/) | Reference for the video upload endpoint |
| [Reels Publishing API](https://developers.facebook.com/docs/video-api/guides/reels-publishing) | Publishing Reels to Pages, limited to 30 API posts per 24 hours |
| [Page access tokens](https://developers.facebook.com/docs/pages/access-tokens) | How the Page token is obtained after login |
| [App Dashboard – Basic Settings](https://developers.facebook.com/docs/development/create-an-app/app-dashboard/basic-settings) | Where the App ID and App Secret are found and how to reset the secret |
| [Platform update: publish_actions (2018)](https://developers.facebook.com/blog/post/2018/07/31/platform-update-publish-permission/) | Why posting to personal profiles is no longer possible |

For the API calls the backend makes with these credentials, see
[platform-apis.md](platform-apis.md).
