## What and why

<!-- What does this change, and why? Link the issue it closes, for example "Closes #123". -->

## How I tested it

<!-- Commands you ran, and anything you checked by hand. -->

## Checklist

- [ ] `npx tsc --noEmit`, `npm run lint`, `npm test` and `npm run build` pass
- [ ] I added or updated tests for the logic I changed
- [ ] I updated the docs, `public/openapi.json` or `.env.example` if behaviour or configuration changed
- [ ] No secrets, keys or personal data are in the diff
- [ ] If this touches API-key routes or reads user-owned records: ownership is checked (`assertOwnedBy`) because those requests bypass the Firestore rules
- [ ] If this touches `firebase/firestore.rules`: I did not add a client write rule for `admins`
