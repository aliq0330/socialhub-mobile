# The app on an Android emulator (`.github/workflows/android.yml`)

Owner's request (2026-12-28). GitHub's Linux machines can run a virtual Android phone; the Claude Code container cannot (no `/dev/kvm`).

| Step | What happens |
| --- | --- |
| Build | The branch's own code as an x86_64 APK. No Supabase address, no secret, no over-the-air update: the offline demo. It never touches production and needs no account |
| Walk | Three phones side by side (Android 14, Pixel 6). `tools/android/walk.py` opens each of the five listed venues and the nine arena games in a freshly started app |
| Report | A table in the run's summary; a picture and the phone's log for every place as `walk-*` files |

A 3D place counts as opened only when its scene is drawn: the middle of the picture is not mostly one colour (`FLAT`) and the words that could be read say nothing of loading. The first runs believed a screen whose words could not be read, and called six loading screens "opened".
A place is **broken** when the app dies, the way there is not found, the app shows its own error, or the middle of the picture is one plain colour.

**Not proven by it:** speed, heat and battery (the emulator has no graphics chip), touch, iPhones, anything that needs an account or a second person, real phones' graphics drivers.
Nothing becomes `DEVICE_TESTED` through it. Look at the pictures: the script only knows "something was drawn".

Start: Actions → "Android emulator" → Run workflow (once the file is on `main`), or push a change of `tools/android/` or of the workflow to a `claude/**` branch.
The APKs of EAS hold only ARM code and are not what is tested here.

**First run that reached the phone (2026-12-28):** the start page was fine, every 3D screen closed the app: `Didn't find a correct constructor` for expo-gl's view. Expo's Android template shrinks release builds with R8 and drops it.
The test build now switches the shrinking off. Expo Go is not affected; **a store build of our own would be** (`docs/KNOWN_LIMITATIONS.md`).

**2026-12-29, a crash that comes only now and then:** SIGSEGV three seconds after a start, `android_unsafe_frame_pointer_chase` under `gwp_asan` and `libhermesvm.so`. Android checks the memory of a few starts at random
(GWP-ASan) and its walk runs past the end of Hermes' own stack. `plugins/withoutGwpAsan.js` switches this check off in our own builds (Expo Go is not affected).
In the same run the emulated phone once restarted by itself (`kernel_panic` in the log): the places after it were reported as "the app died" although the app had no part in it.
The walk now notices a restart (`boot_id`), waits for the phone, tries that place once more and writes the restart into the report; a second restart at the same place counts as broken. An app that dies is never tried again.

**2026-12-29, run 52565045347:** start page, five venues and ten games all opened, without the special build switches for R8, and the avatars have skin instead of black (bundled pictures are copied to real files first). The person of the offline demo has no clothes chosen, so the body stands in its underwear there.
