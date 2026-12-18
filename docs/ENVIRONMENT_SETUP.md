# Environment setup: development, staging, production

## The three environments
| | Development | Staging (test) | Production |
| --- | --- | --- | --- |
| Who | a developer's machine (`expo start`) | test builds / testers | the owner's Expo Go channel today, store builds later |
| Supabase project | local stack or the test project | the old Singapore project `pdpbrxwvgbejshnalryq` (Free plan, pauses when idle) or a new one | `utidpxgtiqmxdxtbkojc` (Frankfurt) |
| EAS environment | `development` | `preview` *(see note)* | `production` (and today also `preview`) |
| EAS build profile (`eas.json`) | `development` | `preview` | `production` |
| Update channel | `development` | `preview` | `production` |
| `EXPO_PUBLIC_APP_ENV` | `development` | `staging` | `production` |

Note: today the owner's phone runs the **`preview`** update branch, and that branch talks to the **production** project. Until a separate
staging project exists, set `EXPO_PUBLIC_APP_ENV=production` in the EAS `preview` environment (it describes where the data goes).
When a staging project is created, give it its own EAS environment and channel and set `staging` there.

## Variables (all public, all `EXPO_PUBLIC_*`)
| Variable | Required | Meaning |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | yes (else demo mode) | `https://<ref>.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | yes (else demo mode) | the **publishable / anon** key. A `sb_secret_...` or `service_role` key is refused at start-up and the app falls back to demo mode |
| `EXPO_PUBLIC_APP_ENV` | recommended | `development` / `staging` / `production`; unset = `development` on a dev server, `production` elsewhere |
| `EXPO_PUBLIC_ASSET_BASE_URL` | no | CDN for public files (https only) |
| `EXPO_PUBLIC_MOVEMENT_PROVIDER` | no | realtime transport for rooms (default `supabase`) |
| `EXPO_PUBLIC_ERROR_REPORTING_DSN` | no | reserved for an external error service; unused (reports go to the project's own Supabase) |

Never put a secret in an `EXPO_PUBLIC_*` variable: everything with that prefix is compiled into the app and readable by anyone.
Server secrets (the service-role key, the database password, `SUPABASE_ACCESS_TOKEN`, `EXPO_TOKEN`) live only in GitHub Actions secrets,
the Supabase dashboard and the Edge runtime.

## Start-up validation (`src/core/config/appEnv.ts`)
At start-up the app checks its own settings against its environment and **never blocks** (the same fail-open rule as the app gate).
Problems are shown in Settings → About ("Build settings") and, in non-development builds, sent through the error seam (`source: config`).

| Code | Severity | When |
| --- | --- | --- |
| `secret_key` | error | a secret/service-role key was given as the anon key |
| `backend_missing` | error (warning in development) | no Supabase URL/key |
| `backend_invalid_url` | error | the URL is not http(s) |
| `insecure_url` | error | `http://` outside development |
| `local_backend` | error | localhost / private IP outside development |
| `env_unset` | warning | a release build without `EXPO_PUBLIC_APP_ENV` |
| `staging_uses_production` | warning | staging pointing at `utidpxgtiqmxdxtbkojc` |
| `production_other_project` | warning | production pointing at another `*.supabase.co` project |

## Setting variables
- Local: a `.env` file (git-ignored; copy `.env.example`), read by `expo start`.
- EAS (updates and builds): `expo.dev` → project → Environment variables, per environment, visibility "Plain text" (they are public anyway).
  `eas update --environment preview` and `eas build --profile <p>` read them. Command line:
  `npx eas-cli env:create --environment preview --name EXPO_PUBLIC_APP_ENV --value production --visibility plaintext`.
- CI never needs app variables: tests run without a backend.

## Build numbers
`app.json`: `expo.version` (marketing version, also the runtime version: `runtimeVersion.policy = appVersion`), `ios.buildNumber`,
`android.versionCode`. `eas.json` uses `appVersionSource: local` and `autoIncrement` on the production profile, so each store build
raises the build number in `app.json` (commit the change). Changing `expo.version` starts a new runtime: phones on the old version stop
receiving updates for it. Settings → About shows "version (build N)" and the environment.
