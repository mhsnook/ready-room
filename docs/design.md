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

## Components

- **Sidebar counts:** a light-blue filled pill for unread, a grey outlined pill for open threads, explained by a key at the bottom. Open question: unread should count threads with something new, everywhere, not messages.
- **Thread tabs:** browser tabs with rounded tops. The active tab is the colour of the page and has concave feet that join it to the page. Inactive tabs have 1px dividers, a project favicon, a title cut off with an ellipsis, an unread dot and a ×. General is a pinned tab, always first, with no ×. A + opens a new thread.
- **Address bar:** a white pill with the thread's title, owner, project, a stage chip ("Working · 2 of 5 finished") and the gear. On the room screen it sits under the tabs; on Open loops it heads the detail pane.
- **Thread brief (gear):** Context, Goal, Finished when, To-dos (who owes what) and Learned (goes to the owner's memory on close), with the lifecycle Opened → Working → Ready to wrap → Closed across the top.
- **Wrap-up card:** the outcome, the finished-when list, learnings with checkboxes, leftovers with where they go, and Close thread / Keep working.
- **Closed receipt:** a check, the title, the duration, the counts and the outcome, with Read the thread and Reopen.
- **Favours:** a grey inline chip with a bolt, never a tab. On Open loops they collect in a "Favours today" tray at the bottom.
- **Room thread list:** the right-hand list in a room shows that room's open threads as rows with a stage chip and finished-when segments, and closed threads as dashed rows.
- **Open loops page (sketch 30):** a sidebar entry under Ready Room, with unread and open counts. It lists every open thread across every room, newest activity first. Each row has the owner's avatar, the title, an amber "Waiting on you" if it applies, the room it lives in, the project, the stage chip, the finished-when segments, the time and "N new". Filters: All, Waiting on you, Ready to wrap, Quiet, and Any room. Threads closed this week fold into one line, with the Favours tray below. The selected thread opens on the right with the address bar and gear, and "Open in Miles's DM →" jumps to its tab in that room.
- Dates: the time for today, the weekday for this week, the date for anything older.

## Picks

- Threads round 2 (sketches 22–24): the Captain locked in C, the hybrid, and added C's tabs styled as browser tabs. They love that the list collects threads so the rooms stay about General.
- Lifecycle flow: sketches 25–29, in the document "Flow: RR App thread lifecycle".
- The Captain also wants round 2's B, the cross-room "Open loops" inbox, kept as its own page: sketch 30.
