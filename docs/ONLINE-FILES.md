# Files from the internet: the wardrobe that is not in the app

Since 2026-12-28 (the owner: "gerekirse modeller internetten uygulamayı açınca insin"). The clothes and hair are not limited by the size of the app any more:
only a plain outfit per body travels with it, everything else is fetched the first time somebody wears it and then stays on the phone.

## What is where
- **With the app** (packs, `src/core/packs/`): both bodies, all heads, the clips, the wings, and the plain outfit of each body (`PLAIN_OUTFIT` in `creator3d/engine/standIn.ts`).
- **On the file server**: every other file of `assets/avatars/clothes/`, 348 files, 46 MB. The sources stay in the repository; `node tools/packs.mjs` decides which file goes
  where and writes the list `src/core/online/files.ts` (name, hash, size, and the measure of a picture). Never edit it by hand.
- The card pictures of the creator are in the app: the rails are complete without a line.

## On the phone (`src/core/online/`)
- `address.ts`: `<server>/f/<hash>.<type>`. The address is the content, so an address never changes its meaning and nothing has to be checked again.
- `onlineFile.ts`: phone: into the cache folder `online/`, compared with the expected size, files of an older version are thrown away at the first use; web: the browser's own cache.
- `patience.ts` (pure): six files at a time, 25 s per try, two more tries (0.6 s, 2.5 s), the same file is never fetched twice at once.
- **A garment that cannot be fetched** is replaced by the plain piece of its slot (`standIns`), so nobody stands in a room undressed. In the creator a chip says so and the stage
  tries again by itself and at a tap; in rooms and games the plain piece stays until that avatar is built again. The saved look is never changed by it.

## The server (`server/files/`)
A Cloudflare Worker without code, `socialhub-files`: only files, readable by everybody (they are public in the repository too), no account, no user data, nothing logged by us.
- `tools/files/collect.mjs` puts `server/files/public/` together (not in git) and checks every hash. Files of earlier versions stay **45 days** (`KEEP_DAYS`), because phones run
  the version from before an update for a while; they are copied over from the running server.
- `tools/files/deploy.mjs <address>` deploys only when the files changed and waits until every file answers.
- **Order (`deploy.yml`):** the job `files` runs before `app`: the update that needs a file goes out after the file is there. `web.yml` waits for the same files
  (`tools/files/wait.mjs`) before it publishes the site. Without the Cloudflare secrets the job fails on purpose: an app without its wardrobe must not go out.

## Work on this computer
`node tools/files/serve.mjs` serves the repository's own files on port 8790; start or build the app with `EXPO_PUBLIC_FILES_URL=http://127.0.0.1:8790` (from a phone: the computer's
address). Do this for a garment that is not deployed yet, and for the tools that open a web build (`tools/perf/`, `tools/live/`, `tools/store-pictures/`): otherwise new
garments are asked from the live server, which does not have them, and the plain outfit is shown.

## A new or changed garment
1. Its files into `assets/avatars/clothes/` and its line in the registry (the tools do both), each file under 700 KB (tested).
2. `node tools/packs.mjs` (also run by `npm install`), `node tools/avatars/pictures/make.mjs`. A top, a hairstyle, a helmet, a face or a body also needs its layer of the round portraits:
   `node tools/avatars/pictures/portraits.mjs <its id>` before `tools/packs.mjs` (tested: `portrait.test.ts`).
3. `npm test`: the hashes in the list are compared with the files. Nothing else to do: the merge deploys the files and then the app.

## Limits and what is not verified
- The first visit to a full room fetches the clothes of everybody in it (about 0.2 to 0.5 MB per garment, colours of one garment share the mesh).
- The system may empty the cache folder; then a garment is fetched again.
- Expo Go on a phone (download time, `expo-file-system` with a signal, expo-gl reading a picture from the cache folder) was not tried; the web build was, online and offline.
