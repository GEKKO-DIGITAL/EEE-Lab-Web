# firebase/

Project-level Firebase configuration. Deployed with the root scripts:

| Script                           | What it does                                                         |
| -------------------------------- | -------------------------------------------------------------------- |
| `pnpm emulators`                 | Auth + Firestore + Storage + Functions emulators (UI :4000)          |
| `pnpm firebase:deploy:rules`     | Deploys `firestore.rules`, `firestore.indexes.json`, `storage.rules` |
| `pnpm firebase:deploy:functions` | Builds and deploys `apps/functions`                                  |

- **Rules are deny-all.** All Firestore reads/writes go through the Next.js server using the Admin SDK (which bypasses rules). Binary objects use Supabase Storage (server service-role). Browsers never hold a Firestore or Supabase client.
- **Indexes** are derived from the queries in `apps/web/src/features/*/*.repo.ts`. Field overrides disable indexing on long text fields. Audit retention (365 days) is enforced by the `purgeAuditLogsDaily` function because dates are stored as ISO strings, which native TTL ignores.
- Copy `.firebaserc.example` to `.firebaserc` (aliases: `dev` → `eee-lab-web-dev`, `prod` → `eee-lab-web`). The real file is git-ignored.
- **CI auto-deploy.** `.github/workflows/firebase-deploy.yml` deploys rules + indexes on push to `dev` / `main` whenever files under `firebase/` change (`dev` → `eee-lab-web-dev`, `main` → `eee-lab-web`). Requires GitHub secrets `FIREBASE_SERVICE_ACCOUNT_DEV` and `FIREBASE_SERVICE_ACCOUNT_PROD` (JSON for a service account that can deploy Firestore indexes/rules). You can also run the workflow manually from the Actions tab.
- The emulators need **Java 21+**. In development without Java you can run the web app with `DATA_SOURCE=memory` and `AUTH_MODE=demo` instead (see the root README).
