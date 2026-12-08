# secrets/

Local credentials. This folder is gitignored and excluded from Vercel uploads: never commit it.

For Firestore mode image uploads, also set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in your env file (see `apps/web/.env.example` and ADR 0009).

| File                        | What                                              |
| --------------------------- | ------------------------------------------------- |
| `firebase-web.prod.json`    | Firebase web config, production project (`main`)  |
| `firebase-web.dev.json`     | Firebase web config, dev project (`dev` previews) |
| `service-account.prod.json` | Server key, production project                    |
| `service-account.dev.json`  | Server key, dev project (add it here)             |
| `credentials.txt`           | Original notes both web configs came from         |
| `env.dev.local`             | Ready `.env.local` for local work against dev     |

GitHub Actions (`.github/workflows/firebase-deploy.yml`) also needs repo secrets
`FIREBASE_SERVICE_ACCOUNT_DEV` and `FIREBASE_SERVICE_ACCOUNT_PROD` — paste the matching
service-account JSON so pushes to `dev`/`main` can deploy Firestore indexes and rules.
