# Security policy

ZeImage handles Google Drive access tokens, API keys and a service account key, so we take security reports seriously.

## Reporting a vulnerability

**Do not open a public issue for a security problem.** Report it privately in one of these ways:

1. **GitHub private vulnerability reporting** (preferred): go to the repository's **Security** tab and choose **Report a vulnerability**, or open https://github.com/madnansultandotme/zeimage/security/advisories/new.
2. **Email**: dev.madnansultan@gmail.com

Please include:

- What the problem is and which part is affected (an API route, the Firestore rules, the OAuth flow, and so on).
- Steps to reproduce it, or a proof of concept.
- The version or commit, and whether it affects the hosted instance (https://zeimage.vercel.app), self-hosted copies, or both.
- Your assessment of the impact.

We aim to acknowledge a report within 7 days, to tell you whether we consider it a vulnerability, and to keep you updated until it is fixed. We will credit you in the release notes if you want, and will not if you prefer to stay anonymous.

Please give us reasonable time to fix the problem before you disclose it publicly, and do not access, change or delete data that belongs to other users while you test.

## Supported versions

Security fixes go to the `main` branch and the most recent release. There are no long-term support branches.

## What counts as a vulnerability

Examples of things we want to hear about:

- Reading, changing or deleting another user's images, folders, keys or settings, through the dashboard routes, the `/api/v1` routes or the Firestore rules.
- Bypassing API key checks, rate limits, or the `apiEnabled` switch.
- Becoming an admin without an `admins/{uid}` document.
- Leaking or decrypting stored Google refresh tokens, API key hashes, the service account key or the OAuth client secret.
- Flaws in the Google Drive connect flow (state forgery, token theft, open redirects).
- Serving an uploaded file in a way that runs script in a visitor's browser (for example an unsafe SVG).

Out of scope: problems in Google, Firebase, Vercel or other third-party services themselves, denial of service by sending very large volumes of traffic, and reports that need a compromised device or a stolen API key.

## If a secret leaks

If you run ZeImage and one of these leaks, rotate it right away:

| Secret | What to do |
|--------|------------|
| API key | Delete it in **Settings > API** and create a new one. |
| `FIREBASE_SERVICE_ACCOUNT` | Delete the key in Firebase **Project settings > Service accounts** (or Google Cloud IAM), create a new one, and update the variable. |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Reset it in Google Cloud **Credentials**, then update the variable. |
| `DRIVE_TOKEN_ENCRYPTION_KEY` | Generate a new one and update the variable. Every user must then reconnect Google Drive. |

Also delete the secret from git history if it was ever committed. Removing it in a later commit is not enough.
