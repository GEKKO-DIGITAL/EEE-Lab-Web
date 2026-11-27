# firebase/

Project-level Firebase configuration. Deployed with the root scripts:

| Script                           | What it does                                                         |
| -------------------------------- | -------------------------------------------------------------------- |
| `pnpm emulators`                 | Auth + Firestore + Storage + Functions emulators (UI :4000)          |
| `pnpm firebase:deploy:rules`     | Deploys `firestore.rules`, `firestore.indexes.json`, `storage.rules` |
| `pnpm firebase:deploy:functions` | Builds and deploys `apps/functions`                                  |

- **Rules are deny-all.** All reads/writes go through the Next.js server using the Admin SDK (which bypasses rules). Browsers never hold a Firestore or Storage client.
- **Indexes** are derived from the queries in `apps/web/src/features/*/*.repo.ts`. Field overrides disable indexing on long text fields. Audit retention (365 days) is enforced by the `purgeAuditLogsDaily` function because dates are stored as ISO strings, which native TTL ignores.
- Copy `.firebaserc.example` to `.firebaserc` and set your project id (the real file is git-ignored).
- The emulators need **Java 21+**. In development without Java you can run the web app with `DATA_SOURCE=memory` and `AUTH_MODE=demo` instead (see the root README).
