# Changelog

## 2.7.2 — medical leave, worked through

- Overview has a Medical leave section that always shows the rule worked through, now and at term end: attended (co-curricular included) / conducted, overall without leave, whether it is in the 74.50–84.49% band, how much leave counts (up to 85%), and overall with leave.
- Hours not on CUE yet (applied for, or expected) can be typed in and are counted with CUE's.

## 2.7.1 — one subject per course

- A course CUE marks as both Theory and Practical (6BBA B Predictive Analytics) is one subject, using CUE's course total, in both weekly slots. Boards that had it as two subjects merge them on the next refresh, keeping slots, extras, cancels and planned bunks.

## 2.7.0 — medical leave and co-curricular

- Medical leave follows CHRIST's rule as CUE states it: it counts only towards the overall aggregate, only when that is from 74.50% to 84.49%, and lifts it to 85% at most. The overall spare bunks (to your target and to 85%) and the term-end figure include it; each subject's own numbers don't, because CUE gives medical leave only as an overall total.
- Co-curricular hours always count. They are added to a subject's attended hours when CUE's attended figure leaves them out, never twice.
- 6BBA B Predictive Analytics: back to one slot each (Tue 10:00 Theory, Fri 1:00 Practical). CUE marks each class as either Theory or Practical, not both, so the 2.5.4 shared slots counted every class twice.

## 2.6.0 — board updates itself

- "Open full board" in the popup now opens the website, which always runs the newest board. Board fixes reach every PC without reinstalling the extension.
- The website and the extension share one saved board: the website takes the extension's saved board on first open, and every save goes back to the extension. The newest copy wins. Nothing leaves the browser.
- The extension itself (reading CUE) still updates only when it is reloaded.

## 2.5.4 — 6BBA B Predictive Analytics practical

- CUE reports Predictive Analytics in Finance as a Theory and a Practical row and marks both for every class, but the 6BBA B timetable gave the weekly slots to Theory only, so Practical showed "no classes in the timetable". Both slots (Tue 10:00, Fri 1:00) now count for Theory and Practical.

## 2.5.3 — spare bunks to 85%

- Overview shows spare bunks before term end to finish at 85% (overall, and a "Spare to 85%" column per subject), next to the ones for your target. Hidden when the target is already 85% or more.

## 2.5.2 — even-semester calendar

- 6BBA B term end moved from 25 Jan to Fri 5 Mar 2027 (last instruction day). Both class calendars now follow the UG even-semester calendar: Christmas vacation 23 Dec–3 Jan, mid-sem exams 4–9 Jan (no classes), Makara Sankranti 14 Jan, Republic Day 26 Jan, Maha Shivaratri 6 Mar.
- Working Saturdays: a third Saturday can be marked as a working day so its classes still count (Holidays & term, Timetable tab). Sat 19 Dec is one in both class calendars.
- Profiles still on the old built-in calendar move to the new one on load; a term end or holidays changed by hand are kept.

## 2.5.1 — bug hunt 1

Found by two code reviewers and a breaker, each checked by hand before fixing. Every fix has a test in `tests/`.

**Data risks**
- A partial or hand-edited backup, or a damaged stored board, crashed the board on every load and replaced the old board. Profiles are now checked and filled in on load and restore; a restore that can't render leaves the board as it was, and Load asks once before replacing everything.
- Two open board tabs overwrote each other. A tab now takes the newer copy another tab saved.
- The popup's "Clear saved data" deleted the whole board in one click. It now clears only what was fetched from CUE, and asks first.
- The automatic class timetable replaced hand-added holidays, term end and the third-Saturday setting. Presets now set only the weekly slots (holidays and term end are filled only when a profile has none), and older profiles with their own timetable stay on it.
- Someone else signing in to CUE in the same browser overwrote your profile. Live numbers now go to the profile of the CUE register number they came from; a new sign-in gets its own profile.
- Undo of "Mark a day" restored the whole profile, losing later edits and live numbers. It now reverses only what that day added.
- A pending timetable import could be applied to a different profile after switching.
- Linking a profile with counts to CUE now asks first.

**Wrong results**
- Classes of subjects that no longer count (another section's timetable) were counted in "classes left", the Planner and Can I bunk?.
- A subject with no timetable slots was reported as "can't reach the target". It now says the slots are missing.
- A status update from CUE moved "counts as of" back, so hand-logged or hand-edited days were counted twice.
- "Last marked day" could be stale or today: a stale one is ignored, and when it's today the rest of today still counts as left.
- Theory and Practical rows of one course could land in one subject (live and pasted reports).
- "Reaches target" ignored planned bunks.
- Spare bunks and bunks in a row could exceed the classes left.
- The 6BBA B and BCOM AFA timetables matched other semesters.
- Preset subjects CUE doesn't report were counted as 0/0 with slots.
- Logging a future day dropped the classes in between.
- An impossible last-marked date counted months of past classes.
- Extra classes on a Sunday or holiday were hidden from the Planner; Sunday timetable classes were hidden from the Timetable tab.
- Can I bunk? offered days already gone.
- The popup's target could differ from the board's.
- Timetable import: "9-10 AM" ranges, "Period 1" labels, 7 am classes, "a.m./p.m.", Excel date-times, merged two-hour cells, tab-separated files with commas, and words starting with a day name (Monitoring, Sunil) were misread.

**Security**
- Values from a pasted backup reached the page unescaped (stored XSS on the website).
- SheetJS upgraded from 0.18.5 to 0.20.3 (CVE-2023-30533, CVE-2024-22363).
- The Archivo font is bundled instead of loaded from Google Fonts, so nothing is requested from another site.

**Smaller**
- Extra-class hours capped at 12; negative counts from CUE clamped; a full browser storage is reported; a routine refresh no longer redraws the page while you type; content and popup no longer stop on a null row or time from CUE; refresh doesn't open a second CUE tab while one is loading.

**Speed** (2-year term, 60 classes a week): one full render 12.7 ms → 6.2 ms; building the day list 10.9 ms → 4.8 ms; bunking 200 days one by one 7.3 s → 5.5 s.

**Not changed**
- A live refresh re-ticks "Counts" for a subject CUE reports: CUE decides what counts (2.3 design).
- A 90-minute slot counts as two classes.
- If CUE returns no subjects at all (start of a semester), the last numbers stay.
