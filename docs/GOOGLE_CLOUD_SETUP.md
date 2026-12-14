# Google Cloud setup for Google Drive access

ZeImage stores images in each user's own Google Drive. Signing in uses Firebase Authentication, which only proves identity. Drive access is a second, separate authorization: the user connects Drive once through Google's OAuth consent screen, and ZeImage stores an encrypted refresh token so uploads keep working without the user being online, including uploads made with API keys.

For that you need a Google Cloud OAuth client. This guide covers it, for the hosted instance and for self-hosters alike.

## Which project

Every Firebase project is also a Google Cloud project, with the same project ID. You can create the OAuth client in the Firebase project's Cloud project, or in a separate Cloud project. Using the same project keeps everything in one place.

The OAuth client in this guide is not the one Firebase creates automatically for Google sign-in. Create a new "Web application" client for Drive.

## 1. Enable the Google Drive API

In the [Google Cloud console](https://console.cloud.google.com), select your project and open **APIs & Services > Library**. Search for **Google Drive API** and enable it.

## 2. Configure the OAuth consent screen

Open **APIs & Services > OAuth consent screen** (shown as **Google Auth Platform** in newer consoles).

1. User type: **External**.
2. App name, user support email and developer contact email.
3. **App domain**: set the home page to your address, the privacy policy to `<your address>/privacy` and the terms to `<your address>/terms`. ZeImage serves both pages. Set `NEXT_PUBLIC_CONTACT_EMAIL` so they show a contact address.
4. **Scopes**: add `https://www.googleapis.com/auth/drive.file`.

   This scope only lets ZeImage see files and folders it creates or that the user opens with it. It cannot read the rest of the user's Drive. Google recommends it over broader Drive scopes. Check Google's current requirements for [Drive API scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) and for OAuth app verification before you launch, because the rules can change.

## 3. Publish the app

While **Publishing status** is **Testing**, Google issues refresh tokens that expire after 7 days, and only listed test users can connect. Drive would disconnect for every user every week.

Click **Publish app** to move it to **In production**. For a public instance, also complete Google's verification if the console asks for it.

If Google rejects your domain in the consent screen's authorized domains (shared platform domains such as `vercel.app` can be refused), attach a custom domain to your deployment and use that.

## 4. Create the OAuth client

1. **APIs & Services > Credentials > Create credentials > OAuth client ID**.
2. Application type: **Web application**.
3. **Authorized redirect URIs**: add one for every address the app runs on. Each must match exactly, with no trailing slash:

   | Where | Redirect URI |
   |-------|--------------|
   | Hosted instance | `https://zeimage.vercel.app/drive/callback` |
   | Your domain | `https://<your-domain>/drive/callback` |
   | Local development | `http://localhost:3000/drive/callback` |

4. Create it, then copy the **Client ID** and **Client secret** into `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`.

The client secret is a server secret. Keep it in server environment variables only.

## 5. Add the Firebase authorized domain

This is for sign-in, not Drive. In the Firebase console, **Authentication > Settings > Authorized domains**, add your domain (`zeimage.vercel.app` for the hosted instance).

## What users see

On first use the dashboard asks the user to connect Google Drive. Google's consent screen shows the app name and the `drive.file` permission. After they accept, ZeImage creates a folder named **ZeImage** in their Drive and stores images there.

Users can revoke access any time:

- In ZeImage: **Settings > Storage > Disconnect**. ZeImage revokes the grant at Google and deletes the stored token.
- In their Google Account: **Security > Third-party access**.

After a revoke, uploads return `409 DRIVE_NOT_CONNECTED` until the user connects again.

## Troubleshooting

| Error | Cause |
|-------|-------|
| `redirect_uri_mismatch` | The redirect URI is missing from the OAuth client, or differs in scheme, host or path. |
| `access_denied` or "app is blocked" | The app is in Testing and the user is not a listed test user, or verification is required. Publish it, or add test users. |
| Drive disconnects after 7 days | Publishing status is still Testing. |
| "Google did not return long-term access" | The user already granted access earlier and the consent was skipped. Connect again and accept all permissions. ZeImage always asks for consent, so this is rare. |
| Everyone must reconnect after a redeploy | `DRIVE_TOKEN_ENCRYPTION_KEY` changed. Restore the old value. |
