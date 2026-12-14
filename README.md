# CUE Attendance Board

A Chrome extension for CHRIST University students. It pulls your live attendance from
[CUE](https://cue.christuniversity.in) while you're signed in, and gives you a full bunk planner on top.

**Website:** https://guest0070.github.io/cue-attendance-board/

## What it does

- **Live numbers.** Whenever a CUE tab is open and signed in, the extension asks CUE's own
  attendance service for your current figures, per subject, with Theory and Practical kept separate.
- **Popup.** Overall %, each subject, how many you can bunk in a row, how many you need to attend,
  the latest marked classes, and your basic profile.
- **Full board** (Open full board in the popup):
  - Overview: overall and per-subject %, spare bunks to term end, the date you reach your target,
    and where you'll be on any date.
  - Can I bunk?: tick classes or a whole day and get a verdict.
  - Planner: plan bunks class by class or day by day, with your % at the end of each day.
  - Timetable: picked automatically from your CUE class and section (built in: 6BBA B and VI BCOM AFA); or import your timetable from an Excel or CSV file (with a preview and subject matching), or edit the weekly timetable by hand, extra classes, cancelled classes, holidays, third-Saturday rule, working Saturdays, term end.
  - Profiles: several registers (yours, a friend's); the one linked to CUE takes the live numbers.
  - Backup and restore.

## Website

"Open full board" in the popup opens the website, so board updates arrive on their own. The extension
and the website keep the same saved board, so nothing is lost switching between them. Only changes to
how the extension reads CUE need a reload of the extension.

The same board runs as a website. Without the extension it works as a planner you update by hand.
With the extension installed in the same browser, it shows your live CUE numbers and its Refresh
button fetches fresh ones. The extension passes data to the page inside your browser; nothing is
sent to GitHub or anywhere else.

<a id="install"></a>
## Install

1. Download this repo (Code → Download ZIP) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder.
4. Sign in to CUE (reload any CUE tab that was already open), then click the extension icon.

Works in Chrome, Edge and Brave.

## Privacy

- You sign in to CUE yourself. The extension never sees your password.
- Your sign-in token stays inside the CUE page; it is never saved or sent anywhere.
- Attendance and board data live in the extension's storage on your computer only.
- From your profile, only name, register number, class, programme, campus, university email
  and mobile are copied.
- Each attendance fetch is stamped with the name and register number of whoever is signed in to CUE,
  so a friend signing in to CUE in your browser gets their own profile instead of overwriting yours.
  This stays in your browser like everything else.

## Files

| File | What it does |
| --- | --- |
| `inject.js` | Runs in the CUE page; passes on attendance responses and fetches fresh ones |
| `content.js` | Saves attendance, daily log and basic profile to extension storage |
| `popup.html/js` | The toolbar popup |
| `board.html/js` | The full planner |
| `refresh.js` | Shared "refresh from CUE" helper |
| `background.js` | Lets the website's Refresh button reach CUE |
| `site-bridge.js` | Hands live numbers to the website, only on its own address |
| `ttimport.js` | Reads timetables from CSV and Excel files |
| `xlsx.full.min.js` | [SheetJS](https://sheetjs.com) 0.20.3 (Apache-2.0), the Excel reader |
| `fonts/` | Archivo (SIL Open Font License), bundled so nothing loads from another site |
| `tests/` | Browser and node tests (see Tests below) |
| `docs/` | The website (GitHub Pages). `docs/board.js`, `docs/ttimport.js` and `docs/xlsx.full.min.js` are copies of the root files; keep them the same |

Not affiliated with CHRIST University.

## Timetable files

Import from **Timetable → Import from Excel or CSV**. Any of these layouts works:

- Days down the first column, times across the top row (`9:00-10:00`, `10 AM`, `Period 1 (9:00-10:00)`)
- Times down the first column, days across the top row
- A list with **Day**, **Time** (or Start, with an optional End) and **Subject** columns

Lunch, Break, Free and empty cells are skipped; a two-hour cell counts as two classes. The board
shows a preview and lets you match each name in the file to a subject before it replaces anything.

## Tests

`python3 -m pytest tests` runs the website copy (`docs/`) in headless Chrome over a local server
(postMessage doesn't reach a `file://` page) with a fixed clock, plus `content.js` in node with a
stand-in `chrome.storage`. Needs Python Playwright, Chrome and node.

## Notes for the next bug hunt

- `board.js` keeps its state in block scope; tests reach its functions (`stats`, `render`,
  `parseReport`, `presetFor`) because block function declarations land on `window`. Keep helpers
  that tests call as `function` declarations, not `const` arrows.
- Every profile passes through `fixProfile` on load and restore; add new fields there.
- Live numbers are routed by `attendance.reg` (register number stamped by content.js when the
  numbers arrive). Rows without it (an older extension) go to the linked profile.
- `lastMarked` is only trusted with a matching `lastMarkedAt`; never let "counts as of" move on a
  status message alone.
- Keep `docs/board.js`, `docs/ttimport.js` and `docs/xlsx.full.min.js` byte-identical to the root
  copies (a test checks).
