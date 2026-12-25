# Design: RR App

The Ready Room app's design language, as set on Dec 3, 2026, when the Captain moved it off Sunlo purple.

## Direction

- Star Trek grey and light blue without being corny: the dark chrome is the ship and the light page is the work. No LCARS costume.
- The dark sidebar and tab strip form one frame, like a browser's chrome, around a light working page.

## Type

- UI: Barlow 400–700. Body 14.5px, names 14px/600, metadata 12.5px.
- Antonio 600, tracked .16em, only for the READY ROOM wordmark. The Captain: "don't use the literal star trek font… maybe just for READY ROOM".

## Colour

- Chrome: graphite #1b1f24, active row #2b3139, dividers #3a424c, chrome text #c4ccd5, muted #7c8792.
- Light blue #8cc8ff: the wordmark, unread badges and dots on the dark chrome.
- Page #eef1f4, General column #f7f9fa, thread column #fff, borders #d3dae1.
- Ink #1b2129, secondary #5c6773. On light surfaces the blue is #1f5f99 (links, primary button, done marks), with #dcecfb fills and #1d4f80 text.
- Amber #fbecd2 / #6b4100, only for "Waiting on you".
- Crew avatars as tinted squares: Janeway #e0b878, Data #a8d8c8, Miles #8cc8ff, Keiko #d9b3e6, the Captain #c4ccd5. Project favicons: Sunlo #f4b740, RR App #8cc8ff, Emju #a8d8c8.
- App icon: two white italic R's on #0f7599, the teal-leaning blue of a starship's science and medical uniforms. It is the icon's alone, the same in both modes, and not a shade for the app's screens. The second R sits in front of the first, lower and to the right, and their boxes overlap by 40% each way. The source is `public/icon.svg`.

### Dark mode

Every colour above is a light-mode value, and dark mode computes its own from it (`src/styles/theme.css`). Each palette shade, the app's graphite and azure and every Tailwind palette, goes through one curve in OKLab: the light shades become dark surfaces and the dark shades become light text. Components write light-mode classes such as `bg-neutral-50` or `text-primary-700`, and `dark:` variants are for a dark mode that wants a different idea, not the other end of the scale.

- Lightness: the General column (L 0.98 in light) lands at L 0.30 in dark, above the chrome's 0.24, and graphite-950 (L 0.2) lands at 0.96, with ink (graphite-900) at 0.93. The curve's exponent of 0.6 spaces the pale shades further apart once they are dark, since a step in lightness shows less near black. The General column, the page and its panels, borders and secondary text come out at about L 0.30, 0.35, 0.45 and 0.77.
- Chroma: pale shades gain colour as they turn into dark fills, so a blue fill stays blue; deep shades lose some as they turn into light text, so it does not glare. Chroma is capped near black and white and at 0.14, so dark mode leaves sRGB no further than Tailwind's light palettes already do; a P3 display shows the rest.
- The constants are `--dark-page`, `--dark-ink`, `--dark-curve`, `--dark-chroma-pale`, `--dark-chroma-deep` and `--dark-paper-raise`, together in `.dark` in `theme.css`. A lower curve lifts secondary text and darkens borders.
- Fixed in both modes: the chrome, the tints, and the dot for cards waiting on you on the chrome (`chrome-waiting`). Letters on a tint use `tint-foreground`.
- `paper` (cards, the thread column, text on a filled button) is white in light and sits `--dark-paper-raise` above the page and panels in dark, which the curve alone would put below them.
- A shade's dark value starts from a copy of its light value, since a variable cannot refer to itself; `src/styles/theme.test.ts` fails when a copy no longer matches `@theme` or the installed Tailwind.
- Amber stays the "Waiting on you" colour in both modes: a dark amber chip with light amber text in dark.
- It needs relative colour syntax, `pow()` and `hypot()`: Chrome and Edge 125, Firefox 128, Safari 18. Dark mode sits inside `@supports`, and the app checks the same colour before it sets `.dark`, so an older browser shows light mode in both.
- Settings › General has the picker: System (the default, following the device), Light or Dark. It is this browser's alone, kept in localStorage, so it is not in the Ready Room's details panel. `index.html` applies it before the first paint.

## Components

- **Sidebar counts:** a light-blue filled pill for unread, a grey outlined pill for open threads, explained by a key at the bottom. Unread counts things with something new, never messages: a room's timeline as one, and each open thread in it as another (#73).
- **Thread tabs:** browser tabs with rounded tops. The active tab is the colour of the page and has concave feet that join it to the page. Inactive tabs have 1px dividers, a project favicon, a title cut off with an ellipsis, an unread dot (amber when a card waits on you) and a ×. General is a pinned tab, always first, with no ×. A + opens a new thread. The × takes a tab off the strip and leaves the thread open; it comes back when someone writes in the thread. A shared room has the same strip, where a thread starts from a message, so it has no +.
- **A tab is a page:** each tab, General or a thread, is laid out the same way, its conversation with a sidebar on the right. The tabs are not a navigator for a pane beside General. General's sidebar is the room's details. A thread's sidebar is its own: today, where it began, its project, the cards that wait on you and the documents linked in it; later, what the thread keeps for itself, such as its memories and practices, its links and pull requests, its spend and its outputs. It may be thin, but it is there, so every tab reads the same.
- **Address bar:** a white pill with the thread's title, its agents' avatars, project, the stage chip ("Under way · 2 of 5 finished") and the gear, which carries a dot while the thread has no goal. On the room screen it sits under the tabs, over the thread's conversation and not across its sidebar; on Open threads it heads the detail pane.
- **Stage chip:** Opened is outlined grey, Under way outlined blue, Ready to wrap filled light blue (#dcecfb, #1d4f80 text), and Closed grey with a check. On a row, the finished-when count is a segment for each item instead, filled blue when done.
- **Waiting chip:** whose move it is, before the title on a row: amber "Waiting on you", "Miles working…" in secondary ink with a pulsing light-blue dot, a muted "No answer", or nothing. The tab's dot follows it.
- **Thread brief (gear):** Context, Goal, Finished when, To-dos (yours, then each agent's in the thread) and Learned (each with its target, an agent's memory or a project's rules, and a box to keep it), with the stages Opened → Under way → Ready to wrap → Closed across the top.
- **Cards:** one frame for every kind (`CardFrame`, `src/components/crew/card-fold.tsx`), whose header is the button that folds and opens it. `data-state` is where the card stands and whether it shows: `waiting-open`, `waiting-folded`, `notice-open`, `notice-folded`, `resolved-open` and `resolved-folded`. A waiting card carries the amber "Waiting on you" chip folded or open; an answered one sits on a grey ground. A folded card is one button: its label and outcome on the first line, its title under it. A kind gives its own title and outcome where the defaults do not fit, such as a flow's "2 of 5 approved". `card-fold.test.tsx` renders every state and no other.
- **Wrap-up card:** the outcome, the finished-when list, learnings with checkboxes, leftovers with where they go, the pull request's items with their outcome, and Close thread / Keep working.
- **A pull request's thread:** the title, what it did and its link at the top, in place of the GitHub line. Its items lead the sidebar, each with its proposal, a picker and Accept, or its outcome and Change. "3 to decide" in amber beside the stage.
- **Closed receipt:** a check, the title, the duration, the counts and the outcome, with Read the thread and Reopen.
- **Favours:** a grey inline chip with a bolt, never a tab. On Open threads they collect in a "Favours today" tray at the bottom.
- **Room thread list:** "Threads in this room" takes the sidebar beside any tab, so you can go through threads with it open. It shows the room's open threads, and any closed one whose card still waits, in the same rows as Open threads, with the stage chip and finished-when segments, then the threads closed this week.
- **Keyboard:** a choice made from the keyboard leaves the cursor where it was. Up and Down move through Open threads and "Threads in this room", Left and Right along the tab strip, and Enter or Space opens the thread; Tab then moves on into it. A click or tap opens a tab with the cursor in its message box, except on a touch screen.
- **Open threads page (sketch 30):** a sidebar entry under Ready Room, with unread and open counts. It lists every open thread across every room, newest activity first. Each row has the avatars of the agents in it, the waiting chip, the title, the room it lives in, the project, the stage chip, the finished-when segments, the time and "N new". Filters: All, Waiting on you, Ready to wrap, Quiet, and Any room. Threads closed this week fold into one line, with the Favours tray below. The selected thread opens on the right with the address bar and gear, and "Open in Miles's room" jumps to its tab there.
- Dates: the time for today, the weekday for this week, the date for anything older.

## Picks

- Threads round 2 (sketches 22–24): the Captain locked in C, the hybrid, and added C's tabs styled as browser tabs. They love that the list collects threads so the rooms stay about General.
- Lifecycle flow: sketches 25–29, in the document "Flow: RR App thread lifecycle".
- The Captain also wants round 2's B, the cross-room inbox of threads, kept as its own page: sketch 30, Open threads.
