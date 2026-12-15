# Publishing the SDK to npm

For maintainers. The TypeScript client in [`sdk/`](../sdk) is published to npm as **`zeimage`**. This guide covers the one-time setup, and how to release a new version.

Publishing is permanent. npm does not let you replace a published version, and unpublishing is restricted. Check the package contents (below) before you publish.

## How the package is built

| Item | Detail |
|------|--------|
| Source | `sdk/src/index.ts`, one file, no dependencies |
| Output | `dist/esm` (ES modules) and `dist/cjs` (CommonJS), each with `.d.ts` type definitions |
| Build | `npm run build` in `sdk/`, using the TypeScript compiler installed at the repository root (run `npm ci` in the root first) |
| Entry points | An `exports` map, so `import` and `require` both work and each gets the right types |
| Shipped files | `dist`, `README.md`, `CHANGELOG.md`, `LICENSE`, `NOTICE`, `package.json`. Nothing else. |
| Node.js | 18 or newer |

`npm run verify` (in `sdk/`) does three things and is also what CI and the release workflow run:

1. **Builds** both formats.
2. **Smoke tests** the built output: it loads the package with `import` and with `require`, and makes calls through a fake `fetch`.
3. **Checks the package contents** with `npm pack --dry-run`. It fails if a required file is missing, or if source files, tsconfig files or `.env` files would be uploaded.

## One-time setup

### 1. Create an npm account

Sign up at https://www.npmjs.com/signup and turn on two-factor authentication (**Account > Two-Factor Authentication**, set to authorization and publishing). The package name `zeimage` was free when this was written. Check again with `npm view zeimage`: a `404` means it is still free.

### 2. Do the first publish by hand

npm only lets you configure trusted publishing for a package that already exists, so the first version is published from your computer.

```bash
npm login                      # opens the browser, asks for your 2FA code
npm ci                         # in the repository root
cd sdk
npm run verify                 # build, smoke test, package contents
npm pack --dry-run             # read the file list one more time
npm publish --access public    # asks for your 2FA code
```

`npm publish` runs `npm run verify` again first (`prepublishOnly`), so a broken build cannot be published by accident.

Then check https://www.npmjs.com/package/zeimage and try it in an empty folder:

```bash
npm init -y && npm install zeimage
node -e "const { ZeImage } = require('zeimage'); console.log(typeof ZeImage)"
```

### 3. Turn on trusted publishing

This lets the GitHub workflow publish future versions with no stored token.

1. Open https://www.npmjs.com/package/zeimage/access, then find **Trusted Publisher**.
2. Choose **GitHub Actions** and fill in:
   - **Organization or user:** `madnansultandotme`
   - **Repository:** `zeimage`
   - **Workflow filename:** `publish-sdk.yml` (exactly, with the `.yml`)
   - **Environment:** leave empty
3. Save. npm does not check these values when you save them, so errors only show up on the next publish. Everything is case-sensitive.
4. The package's `repository.url` in `sdk/package.json` must match the GitHub repository. It is set to `git+https://github.com/madnansultandotme/zeimage.git`.

A new trusted publisher configuration must complete its first successful publish within 2 days, or it expires and you recreate it. So do step 4 below soon after.

Optional but recommended once it works: on the package's **Settings**, set **Publishing access** to require two-factor authentication and disallow tokens. Publishing then works only through the workflow or a manual publish with 2FA.

### 4. Check that the workflow works

Release a patch version as described below. The run should end with the package on npm and a **Provenance** badge on the package page, which links the version to the commit and workflow that built it. Provenance is attached automatically for public repositories.

## Releasing a new version

Versions follow [Semantic Versioning](https://semver.org/): a fix is a patch, a backward-compatible addition is a minor, a breaking change is a major.

```bash
# 1. Update the version, without creating a git tag yet
cd sdk
npm version patch --no-git-tag-version     # or minor, or major

# 2. Describe the change in sdk/CHANGELOG.md, then commit and push to main
git add package.json CHANGELOG.md
git commit -m "chore(sdk): release 0.1.1"
git push

# 3. Tag it. The tag must be sdk-v plus the exact version in sdk/package.json.
git tag sdk-v0.1.1
git push origin sdk-v0.1.1
```

Pushing the tag starts [`.github/workflows/publish-sdk.yml`](../.github/workflows/publish-sdk.yml). It:

1. Fails if the tag does not match the version in `sdk/package.json`.
2. Fails if that version is already on npm.
3. Installs dependencies, runs all unit tests, then builds, smoke tests and checks the package.
4. Publishes with provenance.

Watch it under the repository's **Actions** tab. If a check fails, nothing is published: fix the problem, delete the tag (`git tag -d sdk-v0.1.1` and `git push origin :refs/tags/sdk-v0.1.1`), and tag again.

## When the API changes

The SDK follows the `/api/v1` endpoints. When an endpoint, field or error code changes:

1. Update `sdk/src/index.ts`, `public/openapi.json` and `docs/USING_THE_API.md` together.
2. Update `tests/sdk.test.ts`.
3. Release a new SDK version. A change that breaks existing callers needs a major version.

## If something goes wrong

| Symptom | Likely cause |
|---------|--------------|
| Workflow fails with `ENEEDAUTH` or "Unable to authenticate" | The trusted publisher on npmjs.com does not match: check the owner, repository and the workflow filename (`publish-sdk.yml`), including case. |
| `npm publish` says the package already exists, or `403` | That version was published already. Bump the version. |
| Workflow stops at "Tag ... does not match" | The tag is not `sdk-v` plus the exact version in `sdk/package.json`. |
| `check-pack` fails | A required file is missing (run the build), or a file that should not ship is included (see `files` in `sdk/package.json`). |
| Manual publish asks for a one-time password every time | Normal with 2FA. Enter the code from your authenticator app. |
| A bad version was published | Publish a fixed version right away. `npm deprecate zeimage@0.1.1 "Use 0.1.2"` marks the bad one. Unpublishing is limited by npm's policy. |
