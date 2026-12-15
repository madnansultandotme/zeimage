# Contributing to ZeImage

Thank you for helping. This guide covers how to run the project, what to check before you open a pull request, and the rules that keep user data safe.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). To report a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.

## Ways to help

- Report a bug or suggest a feature with the [issue templates](https://github.com/madnansultandotme/zeimage/issues/new/choose).
- Improve the docs in [`docs/`](docs).
- Pick up an open issue. Comment first on anything larger than a small fix, so we can agree on the approach before you spend time on it.

## Set up a development copy

You need Node.js 20.9 or newer, and your own Firebase project and Google OAuth client. Follow [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) up to step 6 to create them, then:

```bash
git clone https://github.com/madnansultandotme/zeimage.git
cd zeimage
npm install
cp .env.example .env.local      # PowerShell: Copy-Item .env.example .env.local
npm run dev                     # http://localhost:3000
```

Use a separate Firebase project for development. Never point a development copy at production data.

The unit tests need no Firebase or Google account.

## Before you open a pull request

Run all four. CI runs the same checks.

```bash
npx tsc --noEmit    # type check
npm run lint        # ESLint
npm test            # Vitest unit tests
npm run build       # production build
```

Also:

- Add or update tests for logic you change. Tests live in [`tests/`](tests) and cover pure helpers: key handling, encryption, rate limiting, ownership checks, query building.
- Update the docs when you change behaviour, an endpoint, or an environment variable. `docs/USING_THE_API.md`, `public/openapi.json`, `.env.example` and the README are the usual places.
- Keep the change focused. A pull request that does one thing is reviewed faster than one that also reformats other files.
- Explain what and why in the pull request description, and how you tested it.

## Project layout

```
src/app/            Pages and route handlers (dashboard, docs, /img/[id], /api/*)
src/components/     UI components and providers
src/lib/            Code shared by the browser and the server (Firebase client, API key format)
src/server/         Server-only code (Drive, Firestore REST, auth, uploads, rate limiting)
sdk/                The `zeimage` npm package (TypeScript client). Releasing: docs/PUBLISHING_SDK.md
firebase/           Firestore security rules and indexes
public/openapi.json The API description
tests/              Vitest unit tests
docs/               Documentation
```

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains how the pieces fit together. Read it before you change authentication, Drive access or the Firestore rules.

## Rules for changes that touch security

These come from how the system works. A pull request that breaks one will not be merged.

1. **API-key requests bypass the Firestore security rules.** They use a service account token. Any code that reads a user-owned record must check ownership with `assertOwnedBy` (or filter by `userId`), and treat someone else's record as "not found".
2. **Never add a client write rule for the `admins` collection** in `firebase/firestore.rules`. Browsers must not be able to create admin documents.
3. **Never log, return or commit secrets**: API keys, the service account, the OAuth client secret, refresh tokens, the encryption key. Error messages shown to users must not echo them.
4. **Validate input at the edge.** Route handlers parse bodies with Zod (`src/server/schemas.ts`) and validate IDs with `assertValidId`. Detect image formats from file bytes, never from a client-supplied type.
5. **Do not hardcode** project IDs, emails, domains or keys. Everything project-specific comes from environment variables.
6. **Keep `NEXT_PUBLIC_*` values non-secret.** They ship to the browser.

## Code style

- TypeScript with `strict` on. Follow the surrounding code.
- Server-only modules start with `import 'server-only';`.
- Route handlers are wrapped in `route(...)` from `src/server/http.ts`, and throw `ApiError` with a stable `code` for errors that API clients should branch on.
- Next.js 16 changes some APIs. Check the guides in `node_modules/next/dist/docs/` before you rely on memory.
- Use Lucide icons. No emoji in the UI.

## Commit messages

Use short, imperative messages with a type prefix, as in the existing history: `feat(api): add folder listing`, `fix(auth): reject expired tokens`, `docs: explain Docker build args`.

## Maintainer checklist: before making the repository public

Run through this once, before the first public push. Each item protects something that cannot be undone after a clone exists.

- [ ] **Scan the full git history for secrets** (for example `gitleaks detect` or `trufflehog git file://.`), not only the working tree. A secret deleted in a later commit is still in history.
- [ ] If anything is found, **rotate it first** (see [SECURITY.md](SECURITY.md#if-a-secret-leaks)), then rewrite history or start a fresh repository.
- [ ] Confirm `.env.local` and any service account file were **never committed**: `git log --all --full-history -- .env.local`.
- [ ] Confirm the **three images in `public/images/`** are yours or licensed for redistribution, and add credits to the README if the license requires them.
- [ ] Review **commit author names and emails** in `git log`. Rewrite them with `git filter-repo --mailmap` if you do not want them public.
- [ ] Turn on **private vulnerability reporting** (repository **Settings > Code security**) so `SECURITY.md` works.
- [ ] Turn on **secret scanning and push protection** (the same page).
- [ ] Protect `main`: require the CI checks and a pull request.
- [ ] In the Firebase project used for the hosted instance, create the first `admins/<uid>` document and deploy the current rules and indexes.

## License

By contributing you agree that your contribution is licensed under the [Apache License 2.0](LICENSE), the same as the project.
