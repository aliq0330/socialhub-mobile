# Reports of problems: the button on every screen

Owner's request, 2027-01-01: a small button on every screen that can be moved; a tap takes a picture of that moment; one picks a ready message, may write a note and mark the spot; the
reports arrive in the staff panel. Design agreed on a canvas first (`PROJECT_PROGRESS.md` 10jc), built in 10jd. Module `src/features/bugs/`.

## For people
- The button (46 px) floats over every page of somebody who is signed in, **also inside an open sheet**. It is dragged anywhere and leans on the nearer edge when let go; the place is remembered on the
  phone. During a match, a race or in a venue it is half transparent. Settings has a switch for it ("Hata bildir düğmesi"); staff can switch the whole module off (Özellikler).
- A tap takes the picture and opens the sheet: eight ready reasons (one must be chosen), a note of up to 500 letters, the picture can be taken out, "Gör" shows everything that is sent.
- **Marking:** pen, rectangle, circle, arrow, line; the last shape is carried or pulled by its end; undo. The first colour ("Oto") is the opposite of the picture's ruling colour (`engine/colour.ts`),
  six more can be chosen. Marks travel beside the picture as numbers (thousandths of its width), never burnt into it.
- What goes along (`services/moment.ts`, type `BugInfo`): page and previous page as route patterns, game or venue, room, people, state; pictures per second now, average and worst of the last minute, stops,
  3D quality; model, system, chip, memory, free space, screen; battery, charging, power saving; kind of connection, way to the server and back; version, update, language, theme, text size; the last twelve
  steps (`core/diagnostics/trail.ts`: pages, connection, leaving the app, scrubbed errors). **Never** names of other people, messages or ids of chats. What cannot be read says "Bilinmiyor".

## The picture
- Phones: `react-native-view-shot` `captureScreen`. A system screenshot of this kind leaves a 3D view black, so every 3D view is a `SceneView` (`core/gl/SceneView.tsx`, RULES.md J.28): for the moment of the
  picture it lays a still of itself over itself, under its buttons. Views that draw only when something changes are asked for one more drawing (`core/gl/asked.ts`).
- Web: the page is drawn once more by `html2canvas-pro` (loaded only then); small differences from the real page are possible.
- Made small (longest side 1280) before it is sent.

## Server (`20270329000000_bug_reports.sql`)
- Table `bug_reports`: no client reads it. `submit_bug` writes (10 an hour; the same id twice is one report), `admin_bugs`, `admin_bug`, `admin_set_bug` are for moderators and above; opening one and changing
  its state are in the audit log.
- Private bucket `bug-reports`, `<user id>/<report id>.jpg`, 2 MB, 30 pictures a day for each person; written by the person, read by moderators through signed addresses.
- **Kept:** the picture 30 days (the daily turn of `server-jobs`, `files_lost`), the report 180 days, both gone with the account.

## For the staff
Panel → **Hata bildirimi** (the number beside it: new ones). Filters Yeni, Bakılıyor, Düzeltildi, Tümü; a report shows the picture with its marks (a tap enlarges), note, state, four numbers (yellow when bad) and
every fact in groups. Names of pages come from `engine/pages.ts`: **a new page is added there**, otherwise its route pattern is shown.

## Tests
`src/features/bugs/__tests__/bugs.test.ts`, `core/gl/__tests__/{liveViews,glviews}.test.ts`, `core/diagnostics/__tests__/trail.test.ts`; database `node supabase/verification/run_all.mjs bug_reports`; the whole way in the
real app on this machine `node tools/live/bugs.mjs`.

## Limits
- **Never tried on a phone.** To be seen there first: the picture itself (`docs/PHONE-CHECK.md`), 3D scenes in it, dragging.
- Android: `captureScreen` leaves out windows over the page (an open sheet may be missing from the picture).
- With the experimental native look of iOS the button does not stand on open sheets.
- A completely frozen app cannot open the report; then reopen it and describe what happened.
- How busy the processor is and how warm the phone is cannot be read from Expo. Model and kind of connection come from `expo-device` and `expo-network`, both part of Expo Go.
- Somebody who is not signed in has no button.
