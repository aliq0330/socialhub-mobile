# Web version (GitHub Pages)

The phone app also builds for the web (Expo web export, React Native Web). The same code, routes, translations and Supabase project are
used; it is not a separate site. Address: **https://aliq0330.github.io/socialhub-mobile/** (the 3D avatar creator is at
`/socialhub-mobile/avatar/creator`, reached in the app through Avatar → Edit avatar → 3D avatar creator).

Status (2026-12-10): `UI_ONLY` for the site. The export, base path and the creator were checked locally in headless desktop Chromium
(390×844 and 375×667). Not checked: Safari / iPhone browsers, the deployed site before the first workflow run, every screen of the app
on the web (only the welcome screen, demo-mode home, profile and the creator were opened).

## How it is built and published

`.github/workflows/web.yml`, on every push to `main` (and by hand: Actions → Web → Run workflow):

1. `npm ci`
2. `eas env:pull --environment preview` with the existing `EXPO_TOKEN` secret, so the site uses the same Supabase URL and publishable key
   as the phone build. Only `EXPO_PUBLIC_*` lines are kept: nothing else may reach a public bundle.
3. sets `experiments.baseUrl` to `/socialhub-mobile` in the CI copy of `app.json` only (the phone build is unchanged)
4. `npx expo export --platform web --output-dir dist-web` (single-page output), `404.html` = `index.html` so deep links work,
   `.nojekyll`
5. force-pushes `dist-web` to the `gh-pages` branch (that branch only holds the built site)

### One-time setting (if the site does not appear after the first run)

GitHub → repository **Settings → Pages → Build and deployment**: Source **Deploy from a branch**, branch **gh-pages**, folder **/ (root)**,
Save. The workflow cannot switch this on by itself (the Actions token may not enable Pages).

## Differences from the phone app

- `Alert.alert` does nothing on React Native Web. Messages and confirmations go through `showMessage` / `confirmAction`
  (`src/shared/utils/dialog.ts`), which use the browser's dialogs on the web. Other screens still call `Alert.alert` directly: on the
  web their pop-ups do not appear (known gap; move them to the helpers when touched).
- 3D: expo-gl renders into a WebGL canvas; the creator loads its pictures with `THREE.TextureLoader` on the web
  (`runtime/files.ts`). The site downloads ~31 MB per sex the first time the creator opens.
- Email links (confirmation, password reset) still point to the redirect URLs configured in Supabase. Signing in, signing up and
  the confirmation links were **not** checked from the web build (only demo mode was used).
- Sessions are stored in the browser (`localStorage` via AsyncStorage's web implementation).

## Local check

```bash
# web export into a folder outside the repository (never into the repository root)
npx expo export --platform web --output-dir /tmp/socialhub-web
```
Without `experiments.baseUrl` the export is served from `/`; serve the folder with any static server that falls back to `index.html`.
To test the Pages path, set `experiments.baseUrl` to `/socialhub-mobile` in a throwaway copy of `app.json` as the workflow does.
