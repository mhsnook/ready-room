# Ready Room

A personal engineering companion: a group chat with AI agents that plan work, design screens and keep track of what is unfinished, with memories you control. It runs as one Cloudflare Worker, which serves the app's static files and its `/api`, and keeps its own data in a Durable Object.

It began as the admin app inside [Sunlo](https://github.com/mhsnook/sunlo), and this repository's history before the move is that app's. Some of it still assumes Sunlo: the activity queries. A project's database reader and its feedback source are settings of the project ("Projects", below).

## Sign-in

[Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/) stands in front of the Worker and decides who gets in. The app has no sign-in page of its own. Access adds a signed token to every request it lets through, and the Worker checks that token on every `/api` request (`worker/access.ts`), so a request that reaches the Worker some other way gets a 401.

To set it up, once:

1. In the Cloudflare dashboard, under **Zero Trust › Access controls › Applications**, add a self-hosted application for the Worker's hostname and its previews' (`ready.emju.in` and `*.ready.emju.in`), with a policy that allows only your email address. Use a hostname application, not the Worker's own **Access** tab: a Worker-level policy refuses WebSocket upgrades, which the crew room needs. Keep both hostnames in this one application: the Worker accepts only tokens with its AUD tag, so a preview behind a second application would answer every `/api` request with a 401.
2. Add a second application for the path `/api/public/*` on the same hostnames (`ready.emju.in/api/public/*` and `*.ready.emju.in/api/public/*`), with a policy whose action is Bypass and which includes Everyone. An Allow policy for Everyone still asks for a login. GitHub's webhook and the signed image links arrive there without a session, and each route checks a signature of its own.
3. Copy the first application's **Application Audience (AUD) Tag** into `ACCESS_AUD` in `wrangler.jsonc`, and your team domain, as `https://<team>.cloudflareaccess.com`, into `ACCESS_TEAM_DOMAIN`. Both appear twice: at the top level and under `previews`.

If either value is empty, the Worker refuses every request outside `/api/public/`.

The Worker has no `workers.dev` address, for production or previews (`workers_dev` and `preview_urls` are off in `wrangler.jsonc`), so the Access hostnames are the only way in. Each branch's preview is at `<preview name>.ready.emju.in`, from `previews_enabled` on the custom domain's route in `wrangler.jsonc` ("Deploying", below). Turn on neither `workers.dev` setting without putting Access in front of it.

The Worker reads the token itself instead of using `ctx.access`, because Workers with static assets do not receive it.

## On a phone

The app installs to a home screen: Chrome offers "Install app" from the menu, and Safari has "Add to Home Screen". That comes from `public/manifest.webmanifest` and the icons beside it, which `index.html` links; there is no service worker, since every screen is a live socket to the crew room and a cache would only serve stale builds. The icons are Sunlo's characters in a purple frame with a gear badge, which `scripts/make-icons.py` builds from a source icon (it needs Pillow):

```bash
python3 scripts/make-icons.py <the source icon>.png public
```

## How data flows

The Activity page's numbers come from `worker/`, a [Hono](https://hono.dev) app that runs SQL against a project's database through the project's database reader ("A project's database", below). The activity queries were written for Sunlo's schema, where the reader is `admin_reader`, a read-only Postgres role that a Sunlo migration creates. A new chart is a new query in `worker/stats.ts` and a Zod schema in `src/lib/stats.ts`.

1. The app calls `GET /api/activity-overview?project=sunlo&days=7` or `GET /api/user-activity?project=sunlo&days=7&limit=20` on its own origin.
2. The Worker checks the Access token ("Sign-in", above).
3. The room says which binding the project's reader names; the routes answer 404 when the project has no reader that the activity queries fit. Without `project`, they read the only project that has one.
4. The Worker connects through that Hyperdrive binding with [postgres.js](https://github.com/porsager/postgres) ("Deploying", below), runs the query and returns one JSON object, which the app parses with the Zod schemas in `src/lib/stats.ts`.

`admin_reader` has `bypassrls`, so it counts across every user's rows, and `default_transaction_read_only`, so it cannot write through any path. It reads every public table except these:

| Table               | admin_reader sees                         | Hidden                                    |
| ------------------- | ----------------------------------------- | ----------------------------------------- |
| `chat_message`      | `id`, `sender_uid`, `created_at`          | the message, who received it, read state  |
| `notification`      | `id`, `uid`, `type`, `created_at`         | who acted and on what                     |
| `user_client_event` | `id`, `uid`, `created_at`                 | error messages, context and URLs          |
| `feedback`          | `id`, `created_at`, `uid`, `kind`, `lang` | the message, the page and the reply email |
| `db_meta`           | nothing                                   | everything                                |
| `auth.*`            | nothing directly                          | passwords, tokens, identities             |

It reads `auth.users` only through the view `admin.user_account`, which exposes `id`, `email`, `created_at` and `last_sign_in_at`. The view exists because the role that runs migrations does not own `auth.users` and cannot grant on it; a view it owns reads the table on `admin_reader`'s behalf. The `admin` schema is not in PostgREST's exposed schemas, so the API never serves it.

`admin_reader` never writes, and nothing here holds a credential that can.

## Projects

A project is an app you build: a name, a key, its repositories on GitHub, where it runs, and a few sentences on what it is. You keep them on the Projects page (`/projects`, linked in the sidebar), and the room stores them in its `project` table, with each project's repositories in `project_repo`. The room starts with one, Sunlo. A project's key is set once.

A project lists up to five repositories, its main one first; Scenetest, for example, has two. A repository belongs to one project at most, and the Projects page refuses one that another project already lists. The main repository is the one a bare `#854` in the project's room, and `sunlo#854` anywhere, mean ("GitHub's running log", below).

Every agent reads every project at the start of every run, in the "Projects" section of its `<crew-context>`, after Common Knowledge. The agents' characters say nothing about any one app, so the same crew works on all of them.

Each project also keeps **a charter of its own**: rules that hold for that project alone, in plain language, such as "Sunlo keeps a lower bar for test coverage on admin screens, because only the admin uses them; look at it again in March". The crew's charter holds what is true everywhere. You add, edit and drop a project's rules in its room's details; there is no proposing, since agents have no tool for it. They live in the `charter` table, keyed by the project's place (`project:<key>`), with kind `rule`, and removing a project removes them. Every briefing carries each project's kept rules under that project in the "Projects" section, in the order you wrote them, up to 1,500 characters a project (`PROJECT_RULES_MAX` in `shared/crew.ts`); the details say when a project's rules run past that, and the briefing tells the agent how many it left out.

What reads a project's fields:

- `look_at_screen` takes a path with a project's key and looks at that page where the project runs.
- The GitHub log is kept per project and repository, and each project's room shows its own ("GitHub's running log", below). The agents' GitHub tools and a draft card name the project and repository they work on ("GitHub: milestones and epics").
- The ticks on a merged pull request ask the project's app for its `version.json` at the project's URL, and a browser checks a merged change there ("Checking a merged pull request").
- A project's database reader decides what `run_sql`, `describe_database`, `activity_between`, the Activity page and the charts in its room read ("A project's database", below).

Each project's feedback comes from an endpoint it serves ("Feedback", below).

### A project's database

A project can have a **database reader**: a Hyperdrive binding to a read-only role in the app's database. Make sure the role has only the permissions you are comfortable with, since every agent with database tools can query what it reads. Connecting one is a deliberate step taken once per app:

1. In the app's database, make a role that can only read, as Sunlo's `admin_reader` above: `default_transaction_read_only`, and grants on just the tables and columns the crew may see.
2. Make a Hyperdrive config for it in the Cloudflare dashboard, under **Storage & Databases › Hyperdrive**, and bind it in `wrangler.jsonc` as `HYPERDRIVE_<KEY>`, such as `HYPERDRIVE_SCENETEST`, at the top level and under `previews`. Deploy.
3. On the Projects page, pick that binding under the project's database reader, say whether the activity queries fit its schema, and write what the crew should know about the database that its catalog cannot say, such as what a null column means. Save.

The Worker checks the name twice: when you save, and on every connection. It must be `HYPERDRIVE` or `HYPERDRIVE_` followed by capitals, digits and underscores, and it must be a Hyperdrive binding the Worker has (`hyperdriveOf` in `worker/data.ts`), so a stored name can reach no other binding or secret. A binding reads one project's database. A reader whose binding has left `wrangler.jsonc` stays on the Projects page, marked missing, and nothing reads through it. Only you set a reader; no agent tool writes one. The room keeps it in its `project_data` table, and removing a project removes it.

Every briefing says, under each project, whether it has a reader and whether `activity_between` fits it, so every agent knows what it can ask Data. The database tools take `project`; without it, they read the project of the room that woke the run, else the only project with a reader, and otherwise refuse with a list of the projects that have one (`resolveDataTarget` in `worker/crew/project-data.ts`).

The activity queries (`activity_between`, the Activity page and the Overview charts) were written for Sunlo's schema, and run only for a project whose reader says they fit. For any other project, Data learns the schema with `describe_database` and writes its own queries with `run_sql`, and keeps what it learns about the schema in its memory. The GitHub tools read `public.user_profile` in every connected reader's database to keep the apps' usernames and user ids off GitHub ("GitHub: milestones and epics", below); a database without that table adds nothing, and one that does not answer refuses the write.

`run_sql` and `describe_database` run in a read-only transaction with an 8-second statement timeout, so a reader whose role could write still cannot write through them.

The room started with one reader: the seeded Sunlo project, through `HYPERDRIVE`, with the activity queries and the schema notes the agents' instructions used to carry.

## The crew

The app is a set of group chats between you and AI agents named for their jobs. The whole crew reads the **shared rooms**:

- The **Ready Room**, where the app opens, is about every project at once: what to work on, and what holds everywhere.
- Each project has **a room of its own**, at `/project/<key>`, for everything about that app. Adding a project on the Projects page adds its room. Sunlo's room holds what was said in a shared room, the one shared room there was before projects.

The **details** beside a shared room (the Details button in the header) depend on the room. The Ready Room's hold the Situation Report, the handbook, the focus, the crew's charter and the fleet standards. A project's room's hold what the Projects page says about the project, with a link there to edit it, that project's focus, the project's charter, and how its repositories stand on the fleet standards; the room of a project whose database the activity queries fit also holds its activity charts (Overview). The agents' profiles, to-dos and memory are in each agent's own room.

In a shared room, CLEF decides who a message wakes ("How a message reaches an agent", below), and each agent answers in the room it was asked in. Each agent also has a room of its own ("Rooms", below).

This section says how each part of the crew works and how to set it up. The model behind it (seats, rooms, where each thing is stored, what stays in code) and the rules every change must keep are in [`docs/architecture.md`](docs/architecture.md).

**Common Knowledge**, the panel labelled "Charter" in the Ready Room's details, holds the few things every agent should always know about you, such as your name and how to refer to you. It is the crew's charter, which each agent's and each project's charter builds on; the code and the API keep the older name. You write it; every agent reads it at the top of every run, and is told never to save memories of its own about how to address you.

**The Situation Report**, first among the documents in the Ready Room's and every agent's room's details, is Riker's document on where each project stands now. Riker keeps it, and you edit it there; every agent reads all of it after Common Knowledge, and an officer whose subject it describes wrong tells Riker. It holds at most 4,000 characters, since every run reads all of it.

**The focus**, in the Ready Room's details, is your own statement of what you are working on now, beside the Situation Report. For each project it keeps whether the project is active this sprint or parked, a stance in your words, such as "I don't want to work on this today: fix it if it is a security problem, otherwise file an issue that won't go stale and close the thread", and the active milestone, as text for now (a title, with `#number` if it has one). You edit it there, or a project's own focus in that project's room's details; agents have no tool to change it, though one may suggest a change. Every agent reads it at the top of every run, after Common Knowledge, in a "Focus" section, and is told to take each stance as your standing instruction for that project. A run woken by a message in a project's room is told first whether that project is parked and what its stance says to do, so a parked project's room behaves the way you asked without being told again. A project you have not set a focus for is active with no stance, and until you set one the briefing says only that every project is active. A stance holds at most 500 characters and a milestone 120, since every run reads every project's. In the sidebar, a parked project's room is dimmed and marked "parked". The room keeps it in its `focus` table, keyed by project key (`worker/crew/focus.ts`, `shared/focus.ts`); `GET /api/focus` returns every project's, and `PUT /api/projects/<key>/focus` sets one. Removing a project removes its focus.

**Voice.** Every compose bar has a mic: press it, talk, and press it again, and what you said lands in the draft for you to read before sending. The speaker button beside it turns on voice replies, which reads each new reply aloud in the agent's own voice as it arrives, at 1.25 times normal speed. Any agent message also has its own read-aloud button. The Worker does both with Workers AI: Deepgram Nova 3 for speech to text and Aura 2 for text to speech (`worker/voice.ts`).

**Images.** Every compose bar takes images: paste one, drop one on the bar, or pick one with the image button. The app scales each image down in the browser, to at most 2,000 px on its long side and under 1.8 MB (a PNG source stays a PNG if it fits at full size; otherwise a JPEG), and shows it as a thumbnail you can remove before you send. A message holds at most 6 images, with or without text. The timeline shows a sent message's images as thumbnails, and a click opens one full size. A paste that holds text as well as an image, such as cells copied from a spreadsheet, pastes the text only. If a send fails, the images that went up stay up, and the next send uses them again. An agent reads a line for each image after the message's text, such as `[image 12 attached, 1280×800]`, wherever the text reaches it (the message that wakes it, its briefing and `read_room`), and an agent whose model takes images looks at one with `look_at_image` ("Images", below).

### Rooms

Each agent has **a room of its own**, at `/room/<key>`, where you talk with it alone and what needs you from it arrives as a card. The sidebar lists them under Crew, each with a count of unread messages and a count of the cards that wait on you.

| Room           | Agent                    | Job              | Status                                                 |
| -------------- | ------------------------ | ---------------- | ------------------------------------------------------ |
| Riker, Command | Cmdr Riker (`command-1`) | First officer    | Runs: weekly brief on Sunday at 04:00, and when called |
| Data, Data     | Data (`command-2`)       | Science officer  | Runs when called                                       |
| Miles, Product | Miles (`product-1`)      | Product manager  | Runs: daily at 07:00 UTC, and when called              |
| Keiko, Design  | Keiko (`product-2`)      | Design           | Runs when called                                       |
| Hoshi, Content | Hoshi (`library-1`)      | Content and docs | Planned                                                |
| Guinan, Growth | Guinan (`learnership-1`) | Growth and users | Planned                                                |

The roster lives in `shared/crew.ts`: each agent's key, name, rank and title. A key is opaque and never changes: it names the agent's Durable Object class and its rows in the room. The keys come from the two rooms the crew once shared, Command and Product, which is why they end in 1 and 2. The code names agents only by key; the names are display text for the app and the prompts, so a name can change without a migration. An agent answers to its name as a handle (@data) and to its key (@command-2). A planned agent has a room, and what you write there waits until it starts.

What you write in an agent's room wakes that agent and nobody else. To bring a second agent into something, write in a shared room, where CLEF routes and everyone reads.

Riker's room holds what was said in Riker's room, and Miles's what was said in Miles's room, including what Data and Keiko said there. Each document went with whoever started it, and Data and Keiko each got a copy of their old room's kept charter entries.

The **details** beside the thread (the Details button in the header) hold the room's documents, its charter and the agent's profile card, status line, character, to-dos, what is open with you, and memory. Riker's details also hold the weekly settings, and Keiko's the painter styles. You can change all of it there:

- **Character**: who the officer is and how it works, the persona its every run starts from. Edit it, or restore the original. The default text lives in code (`shared/characters.ts`); your version lives in the room (`character` table) and wins while it exists. An agent module cannot wait on the room, so the persona reaches the agent as the first section of its `<crew-context>`, "Who you are", not as its system prompt.
- **Memory and to-dos**: add, edit, delete, and tick to-dos done.
- **Open with you**: rename an item, or close it.
- **Charter**: write an entry, which is kept at once, or edit and drop one.

The agent hears about each of these changes at the start of its next run in its own room ("What the admin changed for you", from the `admin_change` table), so it knows why its workspace looks different. Charter changes need no notice, because every briefing carries the room's whole charter.

Every agent keeps one Flue conversation for each place it talks in: `memory` (`CONVERSATION` in `worker/crew/room.ts`) for its own room, one for each thread in its own room (`dm:<id>`, "Threads in an agent's room", below), one for each shared room (`shared:ready`, `shared:project:<key>`), and one for each side-thread it helps in. They can run at the same time, and each keeps only what was said in its place. What the agent knows across them is its memory, to-dos, open items and charter, which every run reads, and a short "What you said elsewhere lately" in its briefing: its own latest two messages in each other place from the last three days, at most 1,500 characters (`worker/crew/elsewhere.ts`). What you say in an agent's own room stays there, unless you ask it to carry it, or it is plainly for the crew. No agent reads another subject's room.

What needs you arrives in the room as a card:

- **Decide**: your call, and the matter is on hold until you answer.
- **Confirm**: the agent acted in your stead, on a reversible matter that a kept charter entry or an earlier answer of yours covers, and asks whether that was right.
- **Escalate**: it needs more than the crew has, with a brief you could hand to a Claude Code session.
- **Worth knowing**: nothing to answer.
- **Change to the plan**: a change an officer proposes. "Do it" saves the decision to its memory and adds a to-do; "Not yet" saves that to memory.

Every card can also be dismissed, with or without a line of feedback. Dismissing wakes nobody, so it never cuts into a reply the agent is writing: the agent hears it, and your feedback, at the start of its next run in the conversation that posted the card, and feedback becomes one of its memories, so it learns what you do not want.

### Threads in an agent's room

A thread keeps one piece of work with an agent apart from its room's main timeline, so you can keep several going with one agent at once. Each thread is a Flue conversation of its own (`dm:<first message id>`): it starts from the same base as any run, the crew's briefing and the agent's memory, and then follows only its own messages.

- **Starting one.** In an agent's room, the thread button in the compose bar sends your next message as a new thread. "Start a thread" under a message in the room makes that message the thread's first, and its first run reads the six messages before it, so a chat that has turned into a piece of work can move into a thread. "Take to a thread" under a message in a shared room asks whose room, and starts a thread there that quotes the message, knows its project, and links back; the shared room gets one small line saying where the work went. An agent woken in a shared room can do the same with `take_to_thread` when you ask it to, or when the request plainly needs a long back-and-forth of its own.
- **In the room.** A thread's first message shows "Thread · 3 replies · 1 new", and the header's Threads button lists the room's threads, open ones first, with what is unread in each. A thread opens beside the room, or over it on a phone, at `/room/<key>?thread=<id>`, and a `[text](thread:<room>/<id>)` link opens it from anywhere. The sidebar's unread count for the room includes its threads.
- **The agent's side.** Your message in a thread wakes the agent in the thread's conversation as a user turn, and its answer is the text it writes, which streams into the thread ("Streamed replies", below). A turn that comes to no text, and no post either, leaves "<name> finished without a reply" in the thread. Its "working…" marker and steps show in the thread, not in the room's timeline. Its briefing has everything a run in its own room has except the room's timeline and cards: the thread, its project if it has one (the GitHub and database tools default to it), and, on its first run, where it began. Flue has no fork, so that is how a thread starts with context. Cards it brings you wait in the room's timeline, where every card waits, and your answer goes back to the thread. A favour it asks with `pass_note` comes back to the thread too.
- **What stays in a thread.** The agent's `memory` conversation sees each open thread by title only, and the message that opened it is left out of what is new in the room. What is said in a thread stays there unless you ask for it to be carried, or it is plainly for the crew; what lasts, the agent saves with `remember`.
- **Closing one.** Only you close a thread, with "Close thread". A closed thread is read-only and stays in the list for two weeks; its conversation is left as it is. The agent says when it thinks the work is done.

The room keeps threads in `dm_thread` (`worker/crew/dm-threads.ts`), and their replies where side-thread replies live, in place `thread:<id>`. The routes are `POST /api/crew/rooms/:room/threads` (`{ start: { from: 'compose' } | { from: 'message' | 'project', messageId }, body?, images? }`), `POST /api/crew/threads/:id/messages` and `POST /api/crew/threads/:id/close`; `GET /api/crew/rooms/:room` lists them in `threads`, and the `dm-thread` socket event says one started or closed.

### Streamed replies

An agent streams its replies in its own room and in its threads: you watch the answer appear as the agent writes it, and the room keeps it as the agent's message when it ends.

- **Your message** reaches the agent's `memory` conversation, or a thread's, as a user turn (`deliverDm` in `.flue/crew.ts`), and its answer is the text it writes. Before streaming, it arrived as a `<room-message>` signal that the agent had to answer with `post_to_room`, and an answer written as text reached nobody. The room records the turn and its conversation in `dm_turn`, follows it with Flue's `init().read(…, { onEvent })` while `keepAlive()` holds the room open, and cuts the reply out of the conversation's stream (`dmSegmenter` in `worker/crew/dm-stream.ts`): the text after your message, up to the next input or the end of the response. Text the agent writes for anything else, such as a ritual that joined the same response, is not part of it.
- **The browser** gets the reply so far in a `dm-delta` socket event, a few times a second, and the whole of it again when it connects mid-reply, so a phone that slept picks up where it was. When the reply ends, the room saves it as the agent's message, and the bubble gives way to it. A reply that came to no text saves nothing.
- **If the room cannot read the reply**, or the read ends without showing your message, it saves nothing and asks the agent to post it with `post_to_room` instead, rather than keep half a reply. A run that fails partway keeps what it wrote. A reply written over several steps, around tool calls, keeps a paragraph break between steps.
- **Two messages before the agent's next turn** get one answer, after the second.
- **There is no stop button.** Flue's abort stops everything queued in the conversation too.
- A component block that does not parse shows as its source, since a streamed reply cannot be refused the way a post can.

### Every room's charter

Each agent's room keeps a **charter**: the admin's principles (philosophy, strategy, taste) and lessons (how they decide), which the room's agent proposes with `propose_charter` and which count only once you keep them. It shows in the room's details, and every run of that agent reads its kept entries.

### The handbook

The handbook is how you want the crew to work, in your own words: a set of Markdown documents that belong to the whole crew, such as "How we name branches" or "How we review". You keep it in the Ready Room's details, under **Handbook**, and the same panel is the **Handbook** tab on the Settings page. There you add a document with a name and a one-line description, write and edit its text in the document view every document has (with its revisions, and restoring an older one), rename it, move it up or down, and retire it. A retired document leaves every briefing and keeps its revisions; you can put it back. Only you write the handbook: no agent tool writes one of its documents, and a fresh install's handbook is empty, since nothing in this repository seeds it.

What the agents read:

- Every briefing has a "Handbook" section after the Situation Report: each document in force, in your order, with its link id, revision and description, and the instruction to read the one that governs the work at hand with `read_document` (room `ready`) and to link it when citing it. The text is not in it.
- **Required reading.** Under each document, mark the agents that must follow it closely. Their briefings carry its text too, up to 4,000 characters a document and 8,000 in all (`HANDBOOK_REQUIRED_MAX` and `HANDBOOK_REQUIRED_TOTAL` in `shared/handbook.ts`), cut at the end of a line, with a line saying how much was left out. The panel says when a document runs past its cap and how much its readers miss, and when an agent's required reading runs past the total. An agent hears under "What the admin changed for you" when you make a document required reading for it, take it off, retire it, or change its text; however many times you save before its next run, it hears once.
- **Suggestions.** An agent suggests a change with `suggest_handbook_change`: the passage as it would have it, and why. It arrives as a card in the agent's own room. "Keep it" records the suggestion against the document and changes nothing else; the document's view lists it below the text, to apply by hand in the editor, then mark Applied, or drop. "Not quite" declines it.

The room keeps the handbook in the same `document` and `document_revision` tables as every room's documents, with the Ready Room (`ready`) as their room, and each document's description, order and retirement in `handbook`, its readers in `handbook_reader` and the suggestions in `handbook_suggestion` (`worker/crew/handbook.ts`). `GET /api/crew/handbook` returns all of it; `POST /api/crew/handbook` adds a document, `PUT /api/crew/handbook/:id` renames it, describes it, retires it or sets its readers, `PUT /api/crew/handbook/order` orders them, and `PUT /api/crew/handbook/suggestions/:id` marks a kept suggestion applied or declined. A document's text is saved through `PUT /api/crew/documents/:id`, like any document's. The schemas are in `shared/handbook.ts`.

The charter, Common Knowledge and the handbook stay apart for now. Common Knowledge holds the few things every agent must know about you on every run, and an agent's charter holds the short principles and lessons about you that its room has learned and you kept. The handbook holds longer text on how the crew works, which an agent reads when the work calls for it, and in full only where you ask.

### Fleet standards

A fleet standard is a practice every repository of every project should adopt, such as "every repository has a /ship-pr skill" or "every repository gets a weekly scan for tech debt". Each project adopts it at its own pace, so the room tracks it per repository. You keep the standards in the Ready Room's details, under **Fleet standards**, and the same panel is the **Standards** tab on the Settings page.

A standard has a short name, the rule in a sentence or two, how to detect the old pattern (a path, a grep, a thing to look for), a minimal and a fuller template in Markdown, and notes from adopting it. A standard you write is in force at once. An agent proposes one with `propose_standard`, which arrives as a card in its room and counts only once you keep it, as a charter entry does. Retiring a standard takes it off the grid and out of the briefings and keeps where each repository stood, as history; you can put it back in force.

Each repository stands on each standard in one of four ways:

- **Meets** it.
- **Delegated**: something else covers it, named in a line, such as the org-wide workflow in `mhsnook/.github`.
- **Differs**, with your sign-off: why, and a day to review it. Only you set it, and no agent can change a repository you signed off. Once the day has passed, the cell is outlined in red with a clock, and the briefing says the review is overdue.
- **Not yet**, which is also where a repository with no record stands.

The panel is a grid of every project's repositories against each standard in force, with a line per project ("2 standards not yet met, 1 review overdue"); click a cell to change it. A project's room's details show its own repositories in the same grid, after the project's charter, and list where the project differs with your reason and review day. The reason is kept with the repository's adoption, not as a rule in the project's charter: a rule can be edited, deleted or moved to another charter from three places, and none of them could keep a review day in step. Taking a repository off a project, or removing the project, removes its adoption rows.

What the agents read and do:

- Every briefing has a "Fleet standards" section with a line per project, the standards of the project whose room woke the run with where each of its repositories stands, and the agent's own sweeps. A standard's templates are not in it: an agent reads one in full with `read_standard`.
- `set_adoption` records that a repository meets a standard, delegates it, or has not got to it yet, with a note. `note_standard` rewrites a standard's notes from adopting it. Both appear in the run's receipt.
- **Sweeping.** "Ask Miles to sweep it" on a standard gives Miles a to-do to bring it to every repository, and his briefing lists the repositories still open. No agent can read a repository's code yet; the agents have issue and pull request tools only. So a sweep drafts, for each open repository, an issue with the rule, how to detect the old pattern and a template, on a card you file, for a Claude Code session to do the work. Miles marks the repository not yet with a note that it is drafted, and after the first one writes what he learned into the standard's notes, so the next goes faster. Only an agent that can draft on GitHub can sweep (`canSweep` in `shared/standards.ts`), which is Miles today. The sweep starts on his next run; write to him in his room to start it now.

The room keeps standards in its `standard` table and each repository's adoption in `standard_adoption`, keyed by standard and repository (`worker/crew/standards.ts`). `GET /api/standards` returns both; `POST /api/standards` adds one, `PUT /api/standards/:id` edits or retires one, `PUT /api/standards/:id/adoption` sets a repository's adoption, and `POST /api/standards/:id/sweep` asks an agent to sweep it. The schemas are in `shared/standards.ts`.

### Settings

The gear in the sidebar opens **Settings** (`/settings`), which shows everything the crew keeps, for every agent and every room, so you can tidy it in one place instead of room by room. The details panels stay as they are.

- **What it shows**, one kind at a time: memories (with the writing-style notes and Data's playbook, which are memories of their own kinds), to-dos (done ones too, however old), open items, charter entries (the crew's charter, each project's rules and each agent's charter), documents, the handbook ("The handbook", above), characters, rituals, parked items ("Rituals", below), and the fleet standards ("Fleet standards", above). Each row says whose it is and when it was saved. It links to the Projects page, and to `GET /api/crew/export` to download everything as YAML ("Deploying", below).
- **Filters**: whose (an agent, a charter or a room), a search over the text, and, for memories, facts, writing style or the playbook. They live in the URL, so the back button and a shared link keep them.
- **Edit in place**: each row has the same edit and delete buttons as the details panels, through the same routes, a to-do can be ticked done, and a character opens in the same editor. A document opens in the document dialog, with its revisions.
- **In bulk**: select rows, or every row shown, and move or delete them. A move goes between owners of the same kind: a memory, a to-do or an open item to another agent, and a charter entry to another charter. A project keeps rules and an agent's room principles and lessons, so a rule or a crew entry moving to an agent's charter becomes the kind you pick. Delete does what the details panels do for one row: a memory or to-do is deleted, an open item closed, a charter entry dropped. Documents and characters are not moved or deleted in bulk.

Each batch is one call to the room (`POST /api/crew/kept/delete` and `/api/crew/kept/move`, which `worker/crew/kept.ts` carries out), in one transaction, so a batch the room refuses changes nothing: one that mixes workspace rows and charter entries, names a project that is not there, would put more than 300 characters into a charter entry, or would move an entry that keeps the reason it was proposed for into the crew's charter, which has no place for one. An agent hears about a batch once, as one line in "What the admin changed for you", such as "The admin moved 3 of your memories to Miles: …", quoting the first five. A move tells both the agent that lost the entry and the one that gained it. Charter changes need no notice, as above. The page reads everything at once from `GET /api/crew/kept`, and the room's socket events keep it and the details panels current.

### Rituals

A ritual is a prompt with a trigger: when the trigger fires, the room tells the ritual's agent, with the prompt, what happened. The app comes with two: "Park and move on", which Miles runs when a pull request closes, and "Weekly meeting", whose prompt Riker follows in the weekly meeting ("The weekly meeting", below). Each ritual is listed in its agent's room's details and on the settings page (Rituals), where you turn it on or off, choose whether it runs for every project or for one, and edit its prompt. The recommended prompt lives in code (`shared/rituals.ts`); your version lives in the room (`ritual` table) and wins while it exists, and "Restore the original" brings the recommended one back. The agent hears about each change at the start of its next run. A trigger is one of a closed set in `shared/rituals.ts`: `pull_request.closed`, merged or not, and `meeting`, when the weekly meeting starts.

**Parked items** are the list "Park and move on" keeps: the boxes a pull request left unchecked when it closed, such as the "Follow-ups" comment at the end of a pull request, or the steps under "After merging" in its description. When GitHub's webhook says a pull request on a project's repository closed ("GitHub's running log", below), the Worker reads the pull request's description from the delivery and its first 100 comments through the GitHub App, and keeps every task-list item that is not ticked (`worker/crew/parked.ts`):

- Only task-list items count (`- [ ]`, with any bullet or number, nested or quoted). A box in fenced code or in an HTML comment, where a pull request template keeps its own, does not.
- Each item keeps the heading it sat under, a link to the description or the comment it came from, and its pull request. Its text is one line of plain text, at most 300 characters, and a pull request parks at most 50 items.
- Only text written by the repository's owner, members and collaborators is read. A pull request or a comment from anyone else parks nothing.
- The same box is parked once: a delivery that arrives through two webhooks, or a pull request that closes again, adds only boxes that are new.

The room keeps the list itself (`parked_item`), so it exists whether or not any agent runs. Each project's room's details show its own (Parked), and the settings page shows every project's. Tick an item done, reword it, drop it, or drop a pull request's waiting items at once; a dropped or done item can be put back. Done, dropped and filed items stay out of sight until you show them, and leave the list after 90 days; waiting ones stay.

When a pull request parked something new, each ritual that is on for its project wakes its agent with a `<ritual-run>`: the ritual's prompt, the pull request, and the new items, quoted and labelled as text from GitHub. The recommended prompt asks Miles to group the items, mark what is already done, draft one issue per group as a card ("GitHub: milestones and epics", below), and drop what is obsolete. A pull request with nothing new to park wakes nobody. The wake counts against the six an hour (`AGENT_WAKES_PER_HOUR`); past that, the agent hears about the items at the start of its next run instead. Every agent can read the list with `parked_items` and keep it true with `mark_parked` (done, dropped, filed with the issue it became, or back to waiting); its changes appear in its run's receipt, and yours reach the agent a ritual told about the items, once a batch, under "What the admin changed for you".

The comments need the GitHub App ("GitHub: milestones and epics", below); its **Issues** permission reads them. Without the App, only the description is read.

### Keiko's sketches

Keiko's main job is to reimagine screens. A **sketches** card shows either options or a flow, and Keiko picks the layout from what you asked:

- **Options** answer one question, such as "@keiko the review screen is a mess": usually three mockups that differ on purpose (a faithful cleanup, a bold reimagining and an off-the-wall idea), lettered A, B, C, each with a one-line idea. View pages through them with the arrow keys. Each mockup has Copy image, Download and Copy brief (its idea and HTML), for pasting into a GitHub issue or a Claude Code session. "Go with A" picks one, and Keiko and Miles both hear which.
- **A flow** is a sequence, such as "@keiko walk me through the first review": the screens someone passes through, numbered 1, 2, 3 in a row, with what the person does between each pair. Click a screen to open it full size, and page through the flow with the arrow keys.

Each step of a flow has its own controls, and the card shows where each step stands. A picture takes no clicks, since what matters can sit in its corners: hover over it, or tab to it, and a View button opens the viewer.

- ✓ approves the step, and "Approve every step" approves them all. Approval only shows you where you stand: nothing in the room waits on it, and you can take it back. Keiko notes it on her next run, without waking. A flow counts as a card waiting on you while any step is unapproved.
- ✕ asks Keiko to draw the step again: a note on what is wrong, and how many new versions (2 by default). Keiko posts them as options that link back to the flow, and the room adds the step's current picture among them at a random place, unmarked. So you can keep what you had, sometimes without noticing it was the same picture. The step keeps its current picture until you pick, with a link to the new versions. The one you go with becomes the step's picture ("Version 2", linked to where you picked it). Keiko does the same when you say it in words ("I don't like number 3"), because `sketch_screens` takes the step to replace.
- The split icon, on an approved step, asks for a sub-flow of it. Keiko posts it as a flow card of its own, linked from the step, so a step can hold several sub-flows, and a sub-flow's steps can be expanded in turn. A redo and an expand can wait on the same step at once.

The step's state lives in the flow card's JSON (`card.sketches`, with `status`, `redo`, `expand`, `versions` and `subflows`), and a card that answers a step names it in `card.from`. The room finds the step from a sketch id by searching the cards that hold it (`flowStepOf` in `worker/crew/room.ts`), and `sketch_screens` checks that step before it draws anything. The pure step logic is `worker/crew/flows.ts`. The admin's controls post to `POST /api/crew/messages/:id/steps/:step`.

Keiko keeps a document per flow ("Flow: First review"), with a Mermaid flowchart whose nodes show the steps' pictures: `s41@{ img: "sketch:41", label: "1. Deck home", w: 120, h: 260 }`. The app fetches each sketch itself and puts a thumbnail into the diagram as a data URI before Mermaid draws it, because Mermaid loads an image to measure it and its strict mode drops `blob:` URLs. Clicking a thumbnail opens the same viewer, and "Page through N screens" under the diagram does too, from the keyboard. If a sketch fails to load, its node is grey, and the diagram draws again the next time it mounts or the window gets focus.

- `look_at_screen` screenshots a page of an app (a path with a project's key, which resolves on that project's URL, or any URL, such as a pull request's preview) or one of Keiko's sketches, in a phone (390×844) or desktop (1440×900) frame, and passes the pictures to Keiko's model in a `harness.prompt`, because a Flue tool result reaches the model only as text. The browser is signed out, so for a screen behind sign-in Keiko asks you to paste a screenshot, and looks at it with `look_at_image`.
- `sketch_screens` takes whole HTML documents that Keiko writes (up to four options, or a flow of up to eight steps), renders each with [Browser Rendering](https://developers.cloudflare.com/browser-rendering/) (the `BROWSER` binding, through `@cloudflare/puppeteer`), and posts the card. The room keeps each picture and its HTML in its `sketch` table, served at `/api/crew/sketches/:id` and `/api/crew/sketches/:id/image`. Keiko can make 24 sketches an hour (`SKETCHES_PER_HOUR`), which leaves room for a whole flow and a few redraws.
- `read_sketch` returns a sketch's HTML, to draw the next version from it.
- Keiko mounts [Impeccable](https://github.com/pbakaus/impeccable)'s design skill with Flue's `useSkill`: its references load only when Keiko activates the skill or reads one. The skill is copied unchanged from upstream v4.8.0 (`plugin/skills/impeccable`, without its `scripts/` command-line tools) into `.flue/skills/impeccable/`, with its Apache-2.0 `LICENSE` and `NOTICE.md`. oxfmt skips it (`.prettierignore`), so it stays as published.

Keiko runs on Claude Opus 5.5 through Workers AI (`MODEL_PRODUCT_2`), with no Anthropic API key: Flue sends `anthropic/…` ids over the `AI` binding in Anthropic's message format. The var holds pi-ai's id, `anthropic/claude-opus-5-5`, because Flue only knows a model's image input and context window from pi-ai's catalog. The binding names the same model `anthropic/claude-opus-5.5` and refuses the other spelling, so `.flue/app.ts` registers Flue's own Workers AI provider (`crewProvider` in `worker/models.ts`, which wraps `cloudflareBindingProvider`) over a binding that rewrites the id (`bindingModelId`) before every call. The same provider sets `cacheRetention: 'short'`, which marks the conversation for Anthropic's prompt cache. Without it, every step pays full price for the whole conversation. It also gives the model the compat flags and thinking levels of pi-ai's Anthropic catalog, which its AI Gateway catalog leaves out (`withAnthropicCatalog`). With them, each request asks Anthropic to drop a thinking block that belongs to an older version of Keiko's instructions or tools (`block_binding` with `drop_block`, under the `thinking-binding-controls-2026-08-01` beta), instead of failing the run with "Invalid `signature` in `thinking` block". pi-ai also marks each turn's effort with an empty system message, which the binding refuses, so `withoutEffortMarkers` removes the markers and sends the last one's effort for the whole request. The blocks are dropped, not kept: after each change to her instructions or tools, Keiko loses her earlier reasoning in that conversation. Opus 5.5 costs $4 per million input tokens, $0.20 per million cached, $5 per million to write the cache, and $20 per million output tokens.

Locally, Browser Rendering starts a Chrome that miniflare downloads. As root, as in a container, Chrome needs `--no-sandbox`, which miniflare adds when `CI` is set: `CI=1 pnpm dev`.

### Keiko's painter

Sketches stay close to what can be built. To find ideas that are not generic, Keiko first has them painted: she writes a tight brief, and image models paint it in up to four very different styles, each as dramatically as the style allows. The paintings come back over the top on purpose. You and Miles take what you like from them; Keiko looks at them with `look_at_image`, takes the parts that work and redraws them within the app's brand with `sketch_screens`. Her persona (`shared/characters.ts`) holds this loop, and asks her to keep what you liked in the Design document and her memory and to use it when she writes briefs and picks styles. The painter is a plain model call per style with a prompt the Worker builds, not an agent.

- `painter_styles` lists the styles. Each has a name, a one-line description, the prompt that sets the style, the model that paints it, and up to four example images. The room seeds ten defaults the first time anyone reads the list (`DEFAULT_PAINTER_STYLES` in `worker/painter.ts`: Minimalist, Maximalist, Swiss editorial, Toy-like, Risograph, Luxury, Brutalist, Hand-drawn, Retro-futurist, Flat illustration), and after that a style you delete stays deleted. You add, edit and delete styles under **Painter styles**, the last section of Miles's room's Details panel, and paste or pick their example images there. Delete asks first, since a default you delete does not come back. The room keeps them in its `painter_style` table, at `GET/POST /api/crew/painter-styles` and `PUT/DELETE /api/crew/painter-styles/:id`.
- `paint` takes a title, the card's message, the brief (the subject and composition), one to four style names, an aspect ratio, and up to four reference images: image ids (a pasted screenshot, an earlier painting, an SVG's rendering) or sketch ids (the room copies a sketch's picture into the image table once, `sketch.image_id`). The prompt is the style's prompt, a line asking for drama, then the brief, then what to do with the references (`paintingPrompt`). Before any model runs, a durable step checks the call and reserves a `painting` row for each style (`reservePaintings` in `worker/crew/paintings.ts`), with no await between the check and the inserts, so paint calls that Flue runs in parallel share the hour instead of each seeing it whole. Each style's model then runs in its own durable step (`step.do`), in parallel, so a retry does not repeat a finished painting. The tool's abort signal and a 150-second deadline per style (`PAINT_TIMEOUT_MS`) cancel the model call and the download; an aborted call posts no card. The Worker downloads each result, since the model's hosted URL expires, and keeps it in the image table as kind `painting`. Then it posts one **paintings** card: each painting with its style, Copy image, Download and open full size, and a "Go with" for each that worked. A style that failed shows its error on the card instead of failing the call. A pick tells Keiko which image to look at and asks her to keep what it says about your taste; Miles hears it too (`paintingPickReports` in `worker/crew/picks.ts`). Keiko can have 12 paintings an hour (`PAINTINGS_PER_HOUR`). Reserved rows count, failed ones too, since each model call was made: a call that dies before it posts leaves its rows with the error "The paint call stopped before this painting was posted."
- `draw_svg` posts SVGs Keiko writes herself (icons, spot illustrations, diagrams) on an **SVGs** card, with Copy SVG and Download. She can draw 24 an hour (`SVGS_PER_HOUR`), and each SVG is at most 1.8 MB (`MAX_SVG_BYTES`), what one row holds.

The models, all through the Worker's `AI` binding (`env.AI.run`), with no API keys. Their inputs follow each model's input schema on Cloudflare's model page (`modelInput` in `worker/painter.ts`):

| Model                                  | Takes                                                                  | Cost (Cloudflare's list price)                         |
| -------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| `black-forest-labs/flux-3-image-klein` | `prompt`, `aspect_ratio`, `resolution: "1k"`, up to 10 `images` (URLs) | $0.009 for the first output megapixel, so about $0.009 |
| `krea/krea-3` (beta)                   | `prompt`, `aspect_ratio`, `resolution: "1K"`, up to 8 `image_urls`     | $0.03 an image, plus $0.07 for each reference image    |
| `recraft/recraftv4-1-flash`            | `prompt`, `size` (the aspect ratio); no reference images               | $0.007 an image                                        |
| `recraft/recraftv4-1-vector`           | `prompt`, `size`; answers with an SVG; no reference images             | $0.08 an image                                         |

So one paint call costs from about $0.03 (four FLUX or Recraft Flash styles) to about $1.24 (four Krea styles with four reference images each). Two FLUX styles, one Krea and one Recraft Flash, with one reference image, cost about $0.13.

A model fetches a reference image itself, so the Worker passes it a signed link (see Images below) that lasts 10 minutes. The links need the app's public HTTPS origin, which the room learns each time the admin loads the app (`GET /api/crew/room` saves it in the room's key-value storage), so a preview's room signs links to the preview. On a local dev server there is no HTTPS origin: `paint` leaves the references out and says so.

The answers differ by model and by page of Cloudflare's docs, so `readModelResult` reads every documented shape: the output schema's `{ image }`, `{ state, result: { image } }`, BFL's `{ id, status: "Ready", result: { sample } }`, Krea's job `{ job_id, status, result: { urls } }`, and an image sent inline as base64 or a `data:` URI. A model that answers with a job that is not finished fails that style with an error that says so. For any answer with no picture, the Worker logs the answer's keys and status. The painter does not poll: BFL's and Krea's polling URLs need the provider's own key, which the binding keeps, and Cloudflare documents no way to wait on a job through the binding. The painter downloads over HTTPS only and stops reading a body as soon as it passes 8 MB, with or without a `content-length`.

A painting can be bigger than one Durable Object row: the room keeps up to 8 MB (`MAX_PAINTING_BYTES`) by splitting the bytes across `image_part` rows, and `loadImage` puts them back together (`worker/crew/image-store.ts`).

**SVGs.** An SVG can carry script, so the room never serves one in a way that can run on the admin origin:

- `checkSvg` (`worker/svg.ts`) reads the SVG as XML, strictly, and refuses, with a message the agent can act on, anything it cannot read (an unquoted value, a comment an HTML parser would end early, an element inside `<style>`, an entity XML does not know) and any SVG that is not one `<svg>` document. Elements and attributes come from an allowlist of drawing ones, so `<script>`, `<foreignObject>`, `<iframe>` and editor metadata such as `inkscape:label` are refused. It also refuses an event-handler attribute (`onload=`, `onclick=`), a `javascript:`, `vbscript:` or `data:text/html` link (also when hidden with entities or whitespace), an `href` or CSS `url()` that points anywhere but inside the SVG or at a `data:image` raster, a URL with any scheme in an animation value (`values`, `to`, `from`, `by`), which the animation writes into another attribute, an `http:`, `https:`, `ftp:`, `file:`, `blob:`, `data:`, `javascript:` or `vbscript:` URL in any other drawing attribute (`fill`, `font-family`), an `<animate>` or `<set>` that changes a link, backslash escapes and `image-set()` in CSS, CSS `@import`, processing instructions other than `<?xml version…?>`, and DOCTYPE and ENTITY declarations. Text for people, in `aria-*`, `data-*` and `xlink:title` attributes and in `<title>`, `<desc>` and `<text>`, may hold any colon or URL: no browser reads it as a link, and the `javascript:` check covers the whole file. It strips a plain DOCTYPE. The check holds for an SVG opened on its own, as a download or pasted into a codebase. It does not use `HTMLRewriter`, which the Node unit tests cannot load, and which parses HTML while an SVG opened on its own is parsed as XML. A vector model's SVG goes through the same check, and fails as that painting's error.
- The app shows an SVG only through `<img>` with a `data:` URL, never a `blob:` URL: an `<img>` runs no script, and a `blob:` URL has the app's origin, so opening one in a tab would. Open full size shows the same `<img>` in a dialog. Download makes a `blob:` link typed `application/octet-stream` when it is clicked, which the browser saves rather than shows.
- `GET /api/crew/svgs/:id` serves the text with `Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:`, `Content-Disposition: attachment` and `nosniff`, for anyone who opens the route itself.
- Each SVG is also rendered to a PNG with Browser Rendering (through an `<img>` too), kept in the image table as kind `svg`, so Keiko can look at it with `look_at_image`. One browser session renders all of a call's SVGs: a `draw_svg` call's, or a paint call's vector paintings. If rendering fails, the SVG is kept without one.

The room keeps SVGs in its `svg` table and each painting in its `painting` table, with the prompt it was painted from.

**Not verified yet.** Image models cannot run locally (the `AI` binding is remote, and the dev server runs without it), so the unit tests cover prompt building, each model's input, every documented answer shape, the unfinished-job error, the abort and deadline, the size cap, SVG checks, the reservation and the retention, and the UI was checked with seeded paintings. On a Cloudflare preview, check: each model's real answer (bare `{ image }` or the wrapped shapes; a URL or inline bytes; whether the binding ever returns an unfinished job, which the log shows as "A painter model answered without a picture" with an unfinished status), that FLUX and Krea fetch the signed links, what format Recraft's vector model really returns (the docs' examples link to JPEGs), whether Recraft takes every aspect ratio the painter offers (its docs show only `4:5` and `1:1`), and the cost of one call in the dashboard.

### Images

The room keeps images in its `image` table (`worker/crew/image-store.ts`): an id, a kind (`upload` for the admin's, `painting`, `svg` for an SVG's rendering, `sketch` for a sketch's picture copied for the painter, `verification` for a browser check's screenshot), the author, the type, the width and height, and the bytes. An upload is at most 1.8 MB (`MAX_UPLOAD_BYTES` in `shared/crew.ts`). A picture over what one row holds, such as a big painting, is split across `image_part` rows (`worker/crew/image-store.ts`), and the image row's own bytes are empty. The Worker reads the type and size from the image's own bytes (`imageInfo` in `worker/images.ts`) and keeps PNG, JPEG, WebP and GIF only. A sketch keeps its picture in its own `sketch` row.

Everything lives in the one CrewRoom Durable Object, which holds 10 GB, and a full store fails every write in every room. So the room deletes paintings, the SVGs of vector paintings, SVG renderings and browser checks' screenshots (kinds `painting`, `svg` and `verification`) older than 30 days (`pruneImages` in `worker/crew/image-store.ts`), unless you went with the painting, a message carries the image, or a style keeps it as an example. A card that showed one shows an empty frame. Uploads, sketches and the SVG text Keiko drew stay. The hourly cron (`.flue/cloudflare.ts`) runs it, so nothing waits on it while a painting is saved. A preview runs no crons and prunes nothing.

- `POST /api/crew/images` stores one image; the body is the image, with its content type. It returns `{ id, width, height }`.
- `POST /api/crew/messages` and `POST /api/crew/rooms/:room/messages` take `images`, a list of those ids, beside `body`. A message carries the ids and sizes in its `images` column.
- `GET /api/crew/images/:id` serves an image to the admin.
- `look_at_image` passes one image to the agent's own model in a `harness.prompt`, with the agent's question, as `look_at_screen` does, because a Flue tool result reaches the model only as text. An agent has the tool only when its model takes images. `useCrewMember` decides that with Flue's `resolveModel`, from the same pi-ai catalog Flue resolves the model from: a model the catalog lists as text only, or does not list, gets a placeholder in place of an image. `command-2`'s DeepSeek model is text only there, so Data has no `look_at_image`, and its instructions tell it to ask what an image shows instead. Change an agent's model, and its tool and instructions follow.

**Signed links.** An image model on Cloudflare, such as `black-forest-labs/flux-3-image-klein`, takes a reference image only as an HTTPS URL that it fetches itself, without the admin's token. `signedImageUrl()` in `worker/images.ts` makes a link to one image that works until it expires (15 minutes by default, at most a day): `/api/public/images/:id?expires=…&sig=…`, where `sig` is an HMAC-SHA256 of the id and the expiry, keyed with the `IMAGE_URL_SECRET` secret. That route serves the image only for a valid signature that has not expired. `worker/api.ts` lets every path under `/api/public/` through without the admin, so each route there must check a signature of its own; every other `/api` route still needs the admin. Without the secret, signing throws an error that says so, and no link is valid. Set it once, with any long random string:

```bash
openssl rand -base64 32 | pnpm exec wrangler secret put IMAGE_URL_SECRET
openssl rand -base64 32 | pnpm exec wrangler preview base-config secret put IMAGE_URL_SECRET
```

Locally, put `IMAGE_URL_SECRET=<any string>` in `.dev.vars` (`.dev.vars.example` lists it). Changing the secret breaks every link already signed, which is harmless, since each lasts minutes.

### Side-threads

For a small favour from another room, such as one check or one number, an officer calls `pass_note`. Its note becomes the first message of a side-thread in its own room, and the officer it asks wakes in a Flue conversation of that thread's own (`thread:<id>`), not its running one. In that run it sees only the thread, with its memory, to-dos and open items, its room's charter, Common Knowledge and the Situation Report, and none of any room's timeline. Its tools are the same as in any run except `pass_note`, so Data can run queries for a favour, and a favour never starts a second thread. It answers with `reply_in_thread` and closes the thread when the favour is done; what it wants to keep it saves with `remember`, which lands in its one memory. The asker hears each reply as a `<thread-reply>` in the conversation that passed the note: a note passed from a shared room's conversation gets its replies there. A thread counts against the hourly limit on agents waking each other, and closes itself after 10 replies. In the app it folds under its first message, read-only.

A thread run and the helper's main run can overlap, so the room keeps them apart by the Flue conversation each runs in: `memory` for the main run, `shared:<place>` for a shared room's run, and `thread:<first message id>` for a thread run (`RunKey` in `worker/crew/runs.ts`). Each row of `edit_log` records the conversation that made it. The thread run's receipt goes in the thread and lists only its own edits, and the main run's receipt lists only the main run's. Every tool that writes to `edit_log` takes the run, which `useCrewMember` in `.flue/agents/use-crew-member.ts` works out once and passes to the tool factories (an agent's own tools come in through its `tools` option). Each run also records its own start, in `conversation_run`, keyed by agent and conversation. A receipt and the GitHub edit cap count from the run's own start. The agent shows as working while any of its runs is going, since the first of them started, in whichever order they start and end; a room shows "<name> is working…" and live steps only for a run in its own conversation, and so do the agent's "working…" under Crew in the sidebar and "working now" on its profile, which are about its own room. The CLEF outcome of a main run does not count replies in a thread where the agent is the helper. Two things stay shared: a thread run's own posts in a room, which count as the main run posting, and the per-run cap on GitHub drafts, which counts both runs' drafts.

### Riker and Data

Riker is your proxy. He knows three things well: the **charter** (your principles and lessons, which you curate together), where the agents overlap or disagree, and the directives he has given the other rooms. Everything else he asks the expert for. Data argues from the evidence: he runs the database queries and takes more steps on a bigger model (`MODEL_COMMAND_2`). He also keeps a **playbook**: the metrics you like in each domain and how you like charts drawn, which he learns from your reactions.

The weekly cycle brings two more kinds of card, each folded to its title and opening lines until you open it:

- **Weekly brief**: Riker's week, in the Ready Room, with its part for each project in that project's room.
- **Pre-meeting report**: Data's numbers for one project, in that project's room, from before the meeting became a thread with Riker alone.

Riker's room keeps what is his alone: the charter cards he and Data propose, and the weekly settings. Anything you want to add to an answer, write in the room: your answers, and the times you overrule Riker, are how Riker learns you.

**The weekly cycle.** An hourly cron finds Sunday 04:00 in your time zone (set in the weekly settings in the details of Riker's room; Cloudflare crons are UTC only) and asks Riker for the week's brief, in the Ready Room. "Ask Riker for the brief now", in the same settings, asks at once; a preview runs no crons, so that is how a brief happens there.

- **The numbers.** The room counts the week itself, from its own tables (`worker/crew/weekly-facts.ts`), and hands them to Riker with the request, so no model counts pull requests. For each active project: its milestone and your stance, open pull requests, open items updated this week, open issues in the focus milestone (matched by title; any milestone when none matches), what merged and closed this week, the browser checks of merged pull requests, parked items waiting, where it stands on the fleet standards, and whether it has a database reader. Each parked project gets one line. Each started agent gets its status line, with its date, and the room's count of its open to-dos, items open with you and cards waiting on you. Titles and check reasons reach Riker quoted, and labelled as text from GitHub.
- **The brief.** Riker writes the judgement around the numbers with `write_brief`: for each active project, where it stands against its focus and milestone, what moved, what is stuck and what waits on you; a line for each parked project; then what holds across projects, and the agenda. Each active project's part is posted in that project's room, with that project's numbers under it. The brief itself is posted in the Ready Room, with a line per project that links to its part and a line per agent. The numbers posted under a brief are counts and references such as `sunlo#12`, which link to the room's copy of GitHub, never a title.
- **Status lines.** Every agent keeps one line on where its work stands with `set_status_line`, shown in its room's details, and the brief quotes it. Nobody is woken for a status, so a week costs the same model runs as before: Riker's brief, and the meeting itself.
- **An older brief stops waiting on you** once a newer one is written: the room answers it "A newer brief replaced this", and its fold says so. Dismissing a brief or a report offers to dismiss the older ones still waiting too: those from earlier briefs, never the current brief's other parts and reports.

### The weekly meeting

The weekly meeting is where you and Riker review the week and agree the plan for the next one: he reviews what is open, asks what you are working on, ticks off what is plainly done, proposes the week's plan and gives advice for it. It follows the brief, and ends in the weekly plan.

- **Starting it.** From the brief on, a banner on every other page invites you to the meeting until it happens. "Start the weekly meeting", above the Ready Room's compose bar and above Riker's own while it is empty, starts a thread in Riker's room and opens it; once the meeting is under way, the same place says "Back to the weekly meeting". If you close the meeting's thread before the meeting ends, the button starts a new one. The meeting is a thread so that it does not fill a room, and so that Riker's answers stream to you. You can also say "what have we got?" in Riker's room, and he calls `start_meeting`, which opens the meeting in a thread of its own, wakes him there and leaves a link in the room, so the meeting always has a thread to come back to. Said in one of his threads, it makes that thread the meeting. While the meeting's thread is open, he points you to it instead; in a shared room he asks you to press the button.
- **What Riker starts from.** On the thread's first run, the room adds the meeting's section to his briefing, built from its own records:
  - today's date, weekday and ISO week in your time zone, and the date of the last meeting;
  - the coach prompt;
  - how the meeting runs here: planning at the level of milestones and epics, cards, ticking off;
  - the brief, as he wrote it in the Ready Room;
  - for each active project: the focus; its open milestones on GitHub, with due dates and how many of their issues are closed; its open epics, with their milestones and how many of each epic's checklist steps are ticked; its open Dependabot alerts by severity; how many open issues and pull requests carry each label, from the room's copy, so security work and dependency bumps that pile up show; open pull requests with the least recently touched first; what merged and closed since the last meeting (the last week when there was none, at most two); the open issues in the focus milestone; parked follow-ups waiting; and feedback waiting;
  - the open milestones and epics across active projects against your cap;
  - last week's plan, and the latest entries of the attention log.

  The milestones and epics are read from GitHub through the App when the meeting starts, since the room's copy keeps no milestone list and no checklists; without the App, or when GitHub does not answer, they come from the room's copy. Titles are quoted as data. Feedback is a count and the age of the oldest item: the room reads each active project's endpoint and keeps only those, never an item's text. `start_meeting` returns the same section in the meeting's thread.

- **Riker holds it alone.** Milestones and epics are where you want the plan to live, so he plans at that level, and reads GitHub further with his own tools (`list_milestones`, `list_epics`, whose answer includes each epic's checklist progress, `read_issue`, `security_alerts`). The room sees only GitHub and the rooms, so he asks you about work elsewhere, such as other Claude sessions, and suggests an issue for each one worth tracking. Anything new on GitHub is still a card first: he asks Miles with one `pass_note`, at the end, to draft it and to make any edit to an issue, an epic's checklist or a milestone. That favour is a model run that counts against the wakes an hour.
- **Closing it.** When you agree the plan, Riker calls `close_meeting`:
  - The plan becomes a new revision of his "Weekly plan" document, at most 2,000 characters (`WEEKLY_PLAN_MAX`): an item for each day or pair of days, naming the project and the two or three items that matter, an item for any break, then the advice.
  - A dated entry goes to the end of his "Attention log": what shipped, what stayed open, signs of order and of thrash, what fizzled. When the log passes the document cap, its oldest entries leave it, and its revisions keep them.
  - One quiet line in the Ready Room links the plan and the thread.
  - A directive follows for each room's principal, but only where the plan gives that agent something specific, with priorities and suggested edits, each marked as a command or a suggestion. The officer applies what it accepts, and the room posts a receipt of the edits it actually made ("👍 3 edits: …"), built from its workspace changes rather than from its own account.

  You close the thread.

- **The plan all week.** Every agent's briefing carries the weekly plan after the Situation Report, so the whole crew knows what the week is for, and every room's details pin it after the Situation Report. On the days between meetings you talk to Riker the ordinary way, and he has the plan and the log as his documents.

**The coach prompt** is the ritual "Weekly meeting" (trigger: the meeting starts), which Riker follows. The prompt in code (`shared/rituals.ts`) is plain on purpose: paste your own over it under Rituals in Riker's room's details, or on the settings page. It carries the tone, and it asks Riker to say where today falls in your sprint rhythm if you have told him what it is, in his memory or the handbook; the app keeps no calendar. Turning the ritual off leaves the meeting without a coach prompt, to run from the brief and the numbers; giving it a project narrows the meeting's numbers to that project.

**The cap**, under "Weekly meeting" in Riker's room's details: how many milestones, and how many epics, may be open at once across the active projects. Riker says when either is over it. With no cap, he only counts.

The room keeps each meeting in its `meeting_session` table (`worker/crew/weekly-plan.ts`, `shared/weekly-plan.ts`), and the cap in `weekly_setting`. `POST /api/crew/meeting` starts the meeting and returns its thread, and `PUT /api/crew/weekly/cap` sets the cap, which `GET /api/crew/command` returns with the meeting's thread.

Briefs, reports and minutes from before the meeting moved to the Ready Room stay where they were posted, in Riker's room; minutes and Data's pre-meeting reports from before the meeting became a thread stay where they are.

### Components in messages

Any agent can put components in its markdown as a fenced block whose language names the component and whose body is JSON: `chart` (line, bar or area), `stats` (a row of headline numbers) and `table` (sortable, optionally filterable). The catalog and its schemas are in `shared/blocks.ts`, and `src/components/crew/blocks.tsx` draws them with the app's own components, in a shared room and in every subject's room. It is the generative-UI pattern without MDX: an agent describes a component and the app decides how it looks, and no agent-written markup or code ever runs. Every tool that posts text refuses a block that does not parse and tells the agent what to fix, so a broken block never reaches you.

### Where things live

- **The agents** are [Flue](https://flueframework.com) agents in `.flue/agents/`. Each agent's Flue identity is its key, set with its `agentName` static, and `@flue/vite` builds each one into a Durable Object in this Worker named after it (`FlueProduct1Agent`, bound as `FLUE_PRODUCT_1_AGENT`). Changing an identity is a `renamed_classes` migration in `wrangler.jsonc`, and it starts the agent's Flue conversation afresh, because Flue keys a conversation by the identity; memory and everything else in `CrewRoom` stays. `.flue/agents/use-crew-member.ts` holds what every agent shares: the model, the tools, and the context each run starts with.
- **The room** is the `CrewRoom` Durable Object (`worker/crew/room.ts`), one instance named `crew` (`ROOM`). The production room holds real data, so a schema change is an in-place migration in its constructor that is safe to run twice, never a new instance name. It is an [Agents SDK](https://developers.cloudflare.com/agents/) `Agent` with no model. Its SQLite holds a shared room and every subject's room, each agent's to-dos, memory and open items, the charter, and CLEF's decision log. It is not in Postgres, so no migration touches it. The app connects to it with `useAgent` at `/api/crew/live`, which reconnects on its own. The room's synced state holds each agent's status, the weekly cycle and each room's count of open cards, and its socket messages announce new messages and workspace changes. The browser sends the Access cookie with the socket's upgrade request, so `worker/api.ts` checks it like any other.
- **The routes** are in `.flue/app.ts`, which adds `/api/crew/*` to the admin API from `worker/api.ts`. `.flue/cloudflare.ts` exports the room and runs the hourly cron: `product-1`'s daily run at 07:00 UTC, `command-1`'s brief, and the GitHub list's pruning and one backfill.

### How a message reaches an agent

CLEF decides where each shared room message goes when you send it:

1. A message that ends in "..." **stacks**: it wakes nobody, and it rides along with your next message that does.
2. An @mention of a started agent **sends** the message to that agent.
3. A message to **everyone** goes to each started agent whose answer it needs. `@channel`, `@crew`, `@everyone` and `@all` (`EVERYONE_HANDLES` in `shared/crew.ts`) make a message to everyone; Clef then gives, for each agent, the probability that the message needs that agent's answer, and every agent at 0.5 or above wakes, with any agent the message @mentions by name. Clef also recognises plain words, such as "hey everyone", "hi all" or "team,". When it names nobody, the message stays in the room. No agent's handle, key or room may be one of those four handles; `roster.test.ts` checks.
4. Otherwise Cloudflare's [Clef](https://developers.cloudflare.com/workers-ai/models/clef/) decision model (`CLEF_MODEL`) chooses between **sending** it to one agent and **leaving it in the room**. When Clef is less than 50% sure which agent should answer, the message goes to Riker, who passes it on. Agents read the room at their next run either way.

Clef writes no text. `worker/crew/clef.ts` asks it typed questions about the message, and Clef returns a probability for every answer: `kind`, a choice of route, everyone or room; `agent`, a choice among the started agents, described by what each looks after; and `wake.<key>`, a yes or no for each agent. The answers become a routing of the same kinds: `route` names exactly one agent, `everyone` names each agent a message to everyone needs, and `room` wakes nobody. A message's stored routing has the same kinds, plus `stack`.

The agents one message wakes run at the same time, each in its own conversation, whether the message was to everyone or @mentioned several. None of them sees the others' answers before it posts, so each one's signal names the others in its `also` attribute, and each answers only its own part. A message to everyone wakes each started agent at most once. What the woken agents do next is bound by the usual limits: six wakes an hour across rooms (`AGENT_WAKES_PER_HOUR`).

When two or more agents answer the same message, each answer has a small "Liked this one" under it. Like one, with a line of why if you want, and every agent that answered hears whose answer you liked, and why, at the start of its next run in that room, under "What the admin changed for you". Nobody wakes for it. Liking another answer moves the pick, and Take back removes it. A note an agent has not read yet is replaced or dropped, so it hears only where you landed; a note it has read stays, and the change follows it. The note says that a pick is feedback on the answer, not a verdict on the agent, and asks the agent to propose a charter entry with `propose_charter` when the pick shows a lasting preference. Only you keep a charter entry.

The room decides which answers go together, not the agents. An agent's message in a shared room records the admin's message that woke the run that posted it (`woken_by`, from the run's `run_message` rows), and the answers to one message from two or more agents are side by side (`sideBySide` in `shared/answers.ts`). The pick is kept on your message, in its `pick` column, and the app sets it with `PUT` and `DELETE /api/crew/messages/:id/pick`. The notes are written in `worker/crew/answers.ts`. Riker and Data are the first pair: Riker gives the confident answer, and Data the thorough one.

While you type, the chip above the compose bar shows the first two rules as they apply, says "To everyone" for an @everyone, and otherwise says CLEF decides when you send. Clef runs only on send. Click the chip to pick a place yourself before you send; "Send to everyone" sends to every started agent. After you send, the note under your message opens the same menu: correct it there, and any agent the message should have woken wakes now. The note under a message to everyone, or under one that woke several agents, names each agent it went to, and its menu has a check for each agent: check one to wake it now, or clear one to tell CLEF it was not needed.

The room logs every decision in `clef_decision`: what CLEF suggested, what the message did, your correction if you made one, and, for each agent the message woke, whether its run posted anything ("posted") or nothing ("silent"). The rows where you picked a place or corrected CLEF are its labels: the latest 20 go in Clef's state, as `admin_corrections`, the next time it decides.

A message that wakes an agent becomes a signal in the conversation of the place it was written in: a `<shared-room-message>` in that shared room's conversation, whose `room` attribute names it, or a `<room-message>` in `memory`, from its own room, and the agent answers where it was asked. CLEF decides for a shared room only; in a subject's room, the principal answers unless you name the associate, and an @everyone there wakes every started member of the room.

### What a run did, step by step

While an agent runs, the room shows its steps under "<name> is working…": each tool it calls, in words ("Ran a query", "Read the Roadmap"), and each block of its model's thinking ("Thought for 5s"). The steps and the agent's messages read in the order they happened. When the agent posts a message in the room you are reading, the steps that led to it fold above it, such as "Worked in 4 steps", and the list under "<name> is working…" starts again from there. When the run ends, any steps after its last message fold under that message. A run that posted nothing in the room folds under what it produced: its receipt, else the message that woke it. A step with input to read, such as the SQL of a query, the error of a failed call, or the thinking text, opens under its line.

- **Where the steps come from.** `observe()` in `.flue/crew.ts` reads Flue's runtime events in each agent's isolate: `tool_start` (the tool and its arguments) and `tool` (failed or not, and how long it took) for every tool the model calls, and `thinking_start` and `thinking_end` for each thinking block. `stepChange` in `worker/crew/steps.ts` turns an event into a step, and `describeTool` puts a tool call in words. A Flue submission is one run: `submission_running` opens it, its steps go to the room's `recordStep`, and `submission_settled` closes it, for every outcome. All of these go to the room one at a time, in the order Flue emitted them, so a run's close always lands after its steps.
- **Runs are keyed by submission, not by the agent's status.** An agent can run in its main conversation and in a side-thread at once, and either run can end first. `RunLog` in `worker/crew/run-log.ts` finds what a run produced from the run's own start time: its last message since then (in its side-thread, or outside side-threads for a main run), else its receipt, else the message that woke it. One conversation runs one submission at a time, so when a run starts, an older run of the same agent and conversation that is still open lost its close: the room marks it failed. A step that arrives after its run closed joins the closed run. The live list under the working marker shows each open run's steps since its last message in the room, whatever the agent's status says. `placeRuns` in `src/lib/run-parts.ts` cuts each main run at the agent's messages in the timeline, by the time each step started; a side-thread's run stays whole, since its replies are not in the timeline.
- **Thinking.** The Workers AI models (DeepSeek, GLM) stream `reasoning_content`, which Flue turns into thinking events. Claude on `product-2` sends thinking blocks when its request turns thinking on, which Flue's default thinking level (`medium`) does for a model its catalog marks as able to reason. A run whose model sends no reasoning shows only its tool calls.
- **What the room keeps** (`run` table): the last 10 runs of each agent (`RUNS_KEPT`), the latest 40 steps of a run (`MAX_STEPS`) with a count of the ones dropped, 300 characters of a tool's input, 200 of an error and 600 of a thinking block. A failed run also keeps Flue's error, up to 500 characters, and shows it under the message that woke the agent, even when the run failed before its first step ("Keiko stopped before its first step"). That is where a model call that fails at once, such as a model id the binding does not know, becomes visible. The app reads them from `GET /api/crew/runs`, and the room's `run` socket event sends each change.
- **The components** come from shadcn's AI Elements: Chain of Thought, Reasoning and Tool are patterns built on shadcn's `Trace` component, which `src/components/ai-elements/trace.tsx` holds, and `src/components/crew/run-steps.tsx` draws runs with it. The admin app keeps `Trace` to itself, since the main app does not use it. `components.json` in this folder points the shadcn CLI here, so `npx shadcn@latest add trace --diff -c apps/admin` from the repo root shows upstream changes. Its `ui` alias puts new files in `src/components/ai-elements/`. When the CLI also offers a `collapsible.tsx` there, delete it: `trace.tsx` imports the main app's Base UI `@/components/ui/collapsible`. Keep the hand edits to `trace.tsx`: `cn` from `@/lib/utils` instead of shadcn's `cn` package (do not add that dependency), and `start`/`end` classes for right-to-left text.

### Room documents

Each room keeps named Markdown documents, which its officers and you write: Riker keeps the Situation Report, the Business plan and status, the Weekly plan and the Attention log, and Miles keeps the Roadmap. They can hold checklists, tables, the crew's chart, stats and table blocks, and Mermaid diagrams such as gantt charts. The app draws Mermaid itself, and shows a diagram that does not draw as its source.

A room's details list its documents, with the Situation Report and the weekly plan pinned first. Open one, and it opens in the document dialog over the room, to read it, edit it, or look through its revisions and restore an older one; a restore saves the old text as a new revision. Every save names the revision it started from, and the room refuses a save from anything but the current revision, so nobody overwrites a change they have not seen. An agent's briefing lists its room's documents with their revisions but not their text; it reads one with `read_document` when it needs it. The Ready Room's documents are the handbook ("The handbook", above). The revision rules live in `worker/crew/documents.ts`, and the tables (`document`, `document_revision`) in `worker/crew/room.ts`.

Anything written about a document links to it. The link is ordinary Markdown whose target is `doc:` and the document's id, as in `[the Roadmap](doc:3)`. An id never changes, so a link keeps working when two documents have similar names. Every agent's briefing prints the id beside each of its room's documents and asks for a link whenever it writes about one, and `read_document` and `write_document` return the link for any document an agent reads or starts. A link resolves against every room's documents, so it works in any room. A shared room has a link of the same kind, `room:ready` or `room:project:<key>`, which the weekly brief uses to point at each project's part. The app resolves the id when it renders. A link in a paragraph of its own, or alone in a list item, shows as a chip with the document's current name, the room that keeps it and the date of its latest revision; a link inside a sentence stays a link, with a card on hover that shows the same, and a link with empty text, as in `[](doc:3)`, shows the current name. A message, a card, a thread reply or another document all render it. Clicking a document, there or in a room's details, the handbook or Settings, opens it in a dialog over the page you are on: the room, an open thread and the details stay as they were underneath. The dialog reads, edits and restores the document as described above, and asks before it closes on an edit you have not saved. An id no document answers to stays plain text, so a wrong id never becomes a dead link. The open document is the `doc` id in the URL, beside the page's own parameters, so a document has an address you can share and the back button closes it. The syntax lives in `shared/crew.ts` (`documentHref`, `documentIdInHref`), which links are chips in `src/components/crew/remark-crew.ts`, the rendering in `src/components/crew/ref-links.tsx`, and the dialog in `src/components/crew/document-dialog.tsx`.

### What an agent can do

Every run starts with a briefing that `worker/crew/briefing.ts` writes: the time, Common Knowledge, the focus, the projects, the fleet standards, the Situation Report, the weekly plan, the handbook, the list of the room's documents, its workspace, what it said lately in its other conversations, and what is new since its last run in the place the conversation is in: a shared room's conversation reads that room, and its own room's conversation reads its room and its cards. Riker's room's members also get the charter and the weekly cycle, and the agents with GitHub tools get what is open on GitHub ("GitHub's running log"). The tools:

- `activity_between`: signups, reviews and each reviewer, new decks, and library and chat counts for a window, for a project whose database the activity queries fit
- `run_sql`: one SELECT against a project's database, through its reader, in a read-only transaction with an 8-second timeout and at most 200 rows
- `describe_database`: the admin's notes on a project's database, then each table and view its reader can read, with the readable columns and their types; with `table`, one table in full
- `post_to_shared_room`: a message in the Ready Room or a project's room, optionally with 2 or 3 buttons
- `post_to_room`: a message in the agent's own room
- `take_to_thread`: from a shared room's conversation, a message there taken to a thread in the agent's own room, where the agent carries on ("Threads in an agent's room")
- `bring_to_admin`: a card in the agent's own room
- `propose_change`: a "Change to the plan" card in the agent's own room
- `read_document`: any room's document, with its revision; room `ready` for the handbook's
- `write_document`: a new revision of one of the agent's own room's documents, or a new document, from the revision it read
- `add_todo`, `update_todo`, `remember`, `forget`, `add_open_item`, `close_open_item`, `read_room`: the workspace
- `look_at_image`, for an agent whose model takes images: one of the images the admin pasted into a message, with a question about it ("Images", above)
- `propose_charter`: an entry for the agent's room's charter, as a card
- `suggest_handbook_change`: a change to a handbook document, as a card ("The handbook", above)
- `read_standard`, `set_adoption`, `note_standard` and `propose_standard`: the fleet standards ("Fleet standards", above)
- `parked_items` and `mark_parked`: the list of parked items ("Rituals", above)
- `set_status_line`: the agent's one line on where its work stands, which the weekly brief quotes ("Riker and Data", above)
- `security_alerts`, for an agent with GitHub tools: the open Dependabot alerts on a project's repository ("GitHub: milestones and epics", below)
- Riker has `write_brief`, `start_meeting` (for a meeting the admin asks for in his room rather than with the button) and `close_meeting` ("The weekly meeting", above), Data has `note_playbook`, Miles has `plan_verification` and `skip_verification` ("Checking a merged pull request", below), and Keiko has `look_at_screen`, `sketch_screens` and `read_sketch` ("Keiko's sketches", above), and `painter_styles`, `paint` and `draw_svg` ("Keiko's painter").

Every agent runs on the Workers AI model in `CREW_MODEL` (`@cf/zai-org/glm-5.3` today, which reads no images) unless its seat has a setting of its own: `MODEL_COMMAND_2` (the same GLM), `MODEL_PRODUCT_1` (`@cf/deepseek-ai/deepseek-v4.1-flash-1017`, which reads images, for Miles, the admin's main worker) and `MODEL_PRODUCT_2` (Claude Opus 5.5). They run through the Worker's `AI` binding, so no model API key is needed. Any Workers AI model that takes tools works, and changing the var is the only step. Flue retries a failed run at most 3 times, because every attempt is a paid model run.

Cloudflare retires Workers AI models a few times a year, and announces each retirement in the [Workers AI changelog](https://developers.cloudflare.com/changelog/product/workers-ai/) a couple of weeks ahead. A retired model answers `410 Gone`, and every agent on it stops answering, so check the vars in `wrangler.jsonc` against each announcement. Each model that needs Workers Paid allows 20 requests a minute per account, or 50 with prepaid AI Gateway credits, which is why Miles has a model to himself.

Every model call the admin Worker makes, for the agents, CLEF, the painter and voice, goes through the `ready-room` AI Gateway (`AI_GATEWAY_ID`), so its logs, costs and limits stay apart from other apps' on the account. The gateway has to exist in the Cloudflare dashboard: only `default` is created on demand. `.flue/app.ts` hands the id to Flue's provider, whose own default is `default`.

**Context size.** Every step of a run sends the agent's whole conversation, so the size of that conversation is the cost of each step. Workers AI caches the prompt (Flue sends `x-session-affinity`), and a cached token costs far less: a fiftieth on DeepSeek, a fifth on GLM. Flue compacts a conversation when it nears the model's window: it folds the older messages into a summary, written by the agent's own model, and keeps the latest 8,000 tokens as they are. Every model the crew runs on has a window of about a million tokens, so `useCrewMember` caps every conversation at about 240,000 tokens (`CONTEXT_BUDGET`) with Flue's `compaction` setting. A model with a window under twice that keeps Flue's default. What an agent must keep past a summary belongs in its memory, which every briefing carries.

### Feedback

People send feedback from inside each project's own app, and the app keeps it. Ready Room reads it from an endpoint the project serves, shows it on the Feedback page and hands it to a triage run. It keeps none of the text: only which items the crew was given and how it triaged them. `docs/feedback-endpoint.md` says what a project's endpoint must do, for someone adding one to their app.

- **A project's source.** On the Feedback page, each project has a "Feedback source": the endpoint's URL. Its token is a Worker secret named after the project, `FEEDBACK_TOKEN_` and the key in capitals with dashes as underscores (`FEEDBACK_TOKEN_SUNLO`), set with `wrangler secret put`. The page names the secret and says whether it is set, and never sees the token. The Worker reads no other secret for a project, so a source cannot send another project's token, or any other secret, to its URL. The room keeps each source in `feedback_source`, keyed by project, and removing a project removes it.
- **Reading.** The Worker reads every project's endpoint each time the Feedback page loads (`worker/feedback.ts`): HTTPS only (plain HTTP only to `localhost`, for local development), no credentials or query in the URL, the token in a bearer header, no redirects, 15 seconds and 1 MB an answer at most, and pages of 100: up to 5 with something untriaged, and 20 in all. Every answer is checked against `EndpointPageSchema` in `shared/feedback.ts`; messages and pages are cut to a length, control characters are dropped, and fields the schema does not name are dropped unread. When a project has no source, or its endpoint fails, its section of the page says so and the other projects still show. The room keeps a cursor per source, before which every item is triaged and more than 30 days old, so a long history is not read on every load.
- **The page** (`/feedback`, linked beside Activity) lists each project's feedback, what waits for triage or everything, with each item's triage. When the project gives a link for an item, the page links to it, for replying from the project; Ready Room never sees a reply address.
- **Triage runs apart.** "Triage now" reads a project's 30 oldest untriaged items and starts a run on them (`startTriage` in `.flue/crew.ts`), in a conversation of its own (`triage:<project>:<time>`) that carries the project. The run's message names the project and its repositories, and the run passes the project to its read-only GitHub tools; a project with no repository has its items sent to the admin instead of filed or planned. Items stay with a run for 30 minutes, so a second click does not hand them to another. `useTriageRun` in `.flue/agents/use-crew-member.ts` gives it only `triage_feedback` and the read-only GitHub tools, so it cannot post, remember, write a document or change GitHub. The text reaches that run's first message and nowhere else: not the room, a briefing, a socket event or a log. Triage is started by hand.
- **Triage.** `triage_feedback` records an outcome for one item of the run's project: filed, planned, duplicate, for the admin, not planned, or spam, with the room it belongs to, the issue and its repository (one of the project's), and a note. It refuses an id that no triage run was given (`feedback_offer`). The triage lives in the room's `feedback_triage` table, keyed by project and the item's id.
- **`admin_reader` can't read Sunlo's feedback text.** It sees only `id`, `created_at`, `uid`, `kind` and `lang` of `feedback`, so `run_sql` can count Sunlo's feedback but never read a message, a page or an email. Feedback is the one place where a stranger writes straight to the crew, so its text must never reach a conversation that can act, and the token that reads it is not the credential the agents query with.

### GitHub: milestones and epics

The Roadmap, a document in Miles's room, is the plan. GitHub (each project's repositories; "Projects", above) holds the part of it that is ready to build, as milestones and epics, and `product-1` keeps them current. An epic is an ordinary issue labelled `epic`, with a checklist of PR-sized steps, inside a milestone; Claude Code sessions take their work from it. The Roadmap links to GitHub by convention, such as `- [ ] Onboarding (sunlo#812)`, and no code parses it.

**Which repository.** Every GitHub tool takes `project`, a project's key, and `repo` (owner/name). Without them, a tool works on the project whose room woke the run (the `room` attribute of the message that woke it), else on the only project with a repository; otherwise it refuses and lists the projects and their repositories. A project with several repositories needs `repo`, so a write never lands on a guess. `resolveGithubTarget` in `worker/crew/github-repos.ts` decides this. A draft card keeps the repository it was drafted for, shows it, and files there; a card from before projects had several repositories files to the oldest project's main repository. Receipts and filing reports name an issue as `owner/name#812`, since they land in the agent's own room.

- **Anything new is a card first.** `draft_issue`, `draft_milestone` and `draft_comment` put a draft on a card in the agent's room. You can edit the draft on the card, then "File it", and the Worker publishes exactly what the card holds (`POST /api/crew/messages/:id/file`). The agent hears back with the number, and with both versions when you edited it; it keeps what it learns as writing-style memories (`note_writing_style`), shown in the room's details as "How you like issues written".
- **A note with the filing.** The card has an optional "Note to <agent>" box, for why you changed the draft or what you think of it. GitHub never gets the note, because the repository is public: the Worker sends GitHub only the draft. When the filing succeeds, the note appears in the room as your own message, marked "Note on “<card title>”" (the card's `answer.noteId` holds its id), and the filing report that wakes the agent quotes it. The note message itself wakes nobody, so the agent runs once. When the filing fails, nothing is posted and the note stays in the box for another try.
- **After that, the agent edits directly.** `edit_issue` and `edit_milestone` change any issue or milestone: an epic's body and checklist, titles, labels, milestones, due dates and state. Each change appears in the run's receipt, built from what the tool did.
- **Reading:** `read_issue`, `list_milestones`, `list_epics` and `github_changes_since`. `command-1` has these read tools only (`githubAccess` in `shared/crew.ts`).
- **Security alerts:** `security_alerts` lists a repository's open Dependabot alerts, most severe first, at most 30, each field one line of plain text. It reads the critical and high ones on their own, so a long list of low ones cannot push them out, and says when GitHub has more than it read. Every agent with GitHub tools has it, and it only reads. It needs the App's **Dependabot alerts** permission (step 1, below); without it, the tool says which permission to grant, and the agent tells you. An alert's summary comes from GitHub's advisory database and its package from the repository, so the tool hands them over as data.
- **What stays in code** (`worker/crew/github.ts`, `.flue/tools/github.ts`): because the repository is public, every write, at the tap for a card and in the tool for an edit, is refused if it contains an email address, a user's id, a username written as a handle (`@name`), or a distinctive username as a whole word. A username is distinctive when it has a digit, a space or punctuation in it, or is not an ordinary English word. A username that is an ordinary English word passes where it appears as a plain word, and so does a word that is a crew member's name or handle, a project's key or name, or your name (from your last message in the room, and at the tap from your Access identity). The draft's card then names it, in a line such as `"month" is also a username in sunlo`, and an edit's receipt names it after the change. The ordinary words are SCOWL's sizes 10 and 20 (about 11,000 words, `worker/crew/english-words.ts`), so a username that is also a common first name, such as "alice", is still refused. Usernames are compared lower-cased. A run may draft at most 5 cards (`DRAFTS_PER_RUN`) and make at most 20 edits (`EDITS_PER_RUN`). Every filed issue gets the `from-crew` label.
- Before its first edit, `product-1`'s prompt has it propose, as one card, how the existing milestones and epics map onto the Roadmap. It reads what changed on GitHub on its daily run.
- "Copy brief" on a card copies its text, with the link once it is filed, for pasting into a Claude Code session.
- "Start in Claude Code" opens a new Claude Code session on the web with a prompt filled in and the repository selected; nothing is sent until you press send there. A filed issue or comment card has it beside "Copy brief", with the link to the issue and then the brief as the prompt. An open issue or pull request has it in its hover card and on its row in the project's GitHub log, and a waiting parked item on its line; their prompt is one line, such as "Please address mhsnook/sunlo#901: <title> (<link>)". The link uses claude.ai/code's prefill parameters, `prompt` and `repositories` (Claude Code docs, "Web quickstart", "Pre-fill sessions"), and clips the prompt to 2,000 characters (`src/lib/claude-session.ts`). The app does not learn whether a session started or how it ended.

Without the three secrets below, no agent has GitHub tools, and each briefing says so.

To set it up, once:

1. On GitHub, open **Settings › Developer settings › GitHub Apps › New GitHub App**. Name it, for example, "Sunlo Crew". Leave **Webhook › Active** off for now ("GitHub's running log", below, turns it on). Under **Repository permissions**, set **Issues** to **Read and write** (it covers labels and milestones), **Pull requests** to **Read-only**, **Checks** to **Read-only**, which the running log's **Check run** events need, and **Dependabot alerts** to **Read-only**, which `security_alerts` needs. Leave everything else at No access. For an App made before `security_alerts`, add the permission on its page and accept it on the installation (**Settings › Applications › Installed GitHub Apps › (the app)**). Create the app and note its **App ID**.
2. On the app's page, **Generate a private key**. GitHub downloads a `.pem` file in PKCS#1 format, and Workers can only read PKCS#8, so convert it:

   ```bash
   openssl pkcs8 -topk8 -inform PEM -outform PEM -nocrypt -in sunlo-crew.pem -out sunlo-crew-pkcs8.pem
   ```

3. **Install App** on your account, on **All repositories** or with **Only select repositories** set to every repository a project lists. The installation id is the number at the end of the page's URL (`github.com/settings/installations/<id>`). One installation covers every repository on the account; a project whose repositories belong to another account or organization would need an installation of its own, which the Worker does not support yet.
4. In each repository, create the label `from-crew`, so the app does not depend on creating it.
5. Set the secrets, then delete both `.pem` files:

   ```bash
   pnpm exec wrangler secret put GITHUB_APP_ID
   pnpm exec wrangler secret put GITHUB_APP_INSTALLATION_ID
   pnpm exec wrangler secret put GITHUB_APP_PRIVATE_KEY < sunlo-crew-pkcs8.pem
   ```

6. Previews do not inherit production secrets. Set the same three in the previews' base configuration, which each new preview copies when it is created (a preview that already exists keeps what it had):

   ```bash
   pnpm exec wrangler preview base-config secret put GITHUB_APP_ID
   pnpm exec wrangler preview base-config secret put GITHUB_APP_INSTALLATION_ID
   pnpm exec wrangler preview base-config secret put GITHUB_APP_PRIVATE_KEY < sunlo-crew-pkcs8.pem
   ```

   A preview files on the same public repository as production.

If the key is still in PKCS#1 format, `githubFor()` throws an error that names the fix.

### GitHub's running log

GitHub tells the Worker when an issue or a pull request changes on a project's repository, through the GitHub App's webhook, or a webhook on the repository, at `POST /api/public/github/webhook`. A delivery names its repository, and the room finds the project that lists it (`project_repo`); a delivery for a repository no project lists is ignored with a 204.

- **A line in the project's room** for each issue or pull request that opens, closes, merges or reopens, such as "#851 opened: Onboarding asks twice" or "PR mhsnook/scenetest-cli#3 merged: Ask once", with a link to it. A line from the project's main repository shows a bare number; one from another of its repositories names that repository. A busy day on GitHub must not bury the room's conversation, so a line stays quiet: it has no routing and its author (`github`) is no agent, so CLEF does not run and no agent wakes, and the timeline groups a run of lines into one block of single lines. The agents' "since your last run" timelines and the room's count of turns between its officers take only the admin's and the crew's messages, so a burst of lines never pushes the conversation out or resets a turn count; the agents that need the lines read the list below instead.
- **What is open now.** The room keeps every open issue and pull request of every project's repositories, and those closed in the last 14 days (`github_item`, keyed by project, repository and number): kind, title, link, labels, milestone, state, and when it was last updated and closed. Each delivery updates it, including changes that post no line, such as a new label, and an older delivery never overwrites a newer state. A webhook only reports changes, so each repository's list starts with one backfill from GitHub's API: the first hourly cron with the GitHub App's secrets ("GitHub: milestones and epics", above) after a project lists the repository reads its open items and those closed in the last 14 days, and after that the room reads nothing more of it from GitHub (`project_repo.checked_at`). A repository a project stops listing leaves the list, with its builds. A delivery that failed shows under the webhook's Recent Deliveries on GitHub, with a button to send it again. Without the App's secrets, the list holds only what deliveries brought.
- **Ticks on a merged pull request.** A merged pull request's line keeps its commit on `main`, and shows how far that commit got. One grey tick means it merged. Two grey ticks mean that Workers Builds built and deployed every Worker it built from the commit: each Worker posts a check run named `Workers Builds: <worker>`, already completed, and the room keeps it (`github_deploy`). Blue ticks mean every one of those Workers answers with the commit, or a later one. Builds are kept per project and repository (`github_deploy`), so a line's ticks count only its own repository's builds. A red cross means a build failed, until a later build of that Worker goes live. A cancelled build, such as one a newer push replaced, is no failure: the line stays at one tick until a later build of that Worker goes live. Hover the ticks for each step and its time. A line older than 90 days, the time the room keeps its builds, shows no ticks. A Worker says which commit it runs in `version.json`, which both Vite builds write from `WORKERS_CI_COMMIT_SHA`: the room reads its own Worker, `ready-room`, through `ASSETS`, and the Worker named after the project's key at the project's URL. A Worker built from a project's other repositories under another name gets no blue ticks, since the room does not know where it runs. The room asks right after a build succeeds, once more 20 seconds later, and then each hour for a day while a build is not live. It asks nothing while every build is live. A Worker whose build skips a merge, such as one whose build watch paths the merge does not touch, posts no check run, so the line waits only for the Workers that built it.
- **Who reads it.** The briefing of each agent with GitHub tools (`command-1` and `product-1`) lists, for each project with a repository, the open pull requests, the open issues last updated first, and what closed or merged in the last 14 days, with titles in quotes and cut to 100 characters. Each item is written so it links from any room: `sunlo#851`, or `owner/name#851` for a repository other than the project's main one. With one project each list holds at most 15 items; with several, the projects share that, down to 4 a list (`githubBriefingItems` in `worker/crew/briefing.ts`). Each project's room's details show its own list, under "Open pull requests on GitHub", and Miles's room's details show every project's.
- **`#854` in a message.** Anywhere a message, card or document renders, `remarkCrew` turns a reference into a link to that issue or pull request. It leaves code, a URL's `#854` and a link's own text alone. A reference takes one of three forms:
  - `owner/name#854`, GitHub's own form, means that repository, from any room, when a project lists it. A path such as `docs/notes.md#3` stays text.
  - `sunlo#854`, a project's key, means that project's main repository, from any room. A word that is no project's key, as in `C#7`, stays text.
  - A bare `#854` means the main repository of the project whose room it is written in. In the Ready Room, in an agent's own room and in a document (which belongs to an agent's room), no one project applies, so a bare `#854` links only while just one project has a repository, and stays text once two do. The agents are told to write `sunlo#854` or `owner/name#854` there.

  On GitHub itself an agent writes `#854` for the same repository and `owner/name#854` for another, as GitHub reads them. Hovering a link shows a card from the room's copy: open, closed or merged, the title, labels, milestone and date. A number the copy does not have still links to GitHub, and its card says the copy does not keep it. The link takes the repositories from `GET /projects`, and the card reads `GET /crew/github` only when it first opens. Both kinds of reference go through `parseRef` and `resolveGithubRef` (`src/lib/refs.ts`) and `RefLink` (`src/components/crew/ref-links.tsx`).

- **Parked items.** A pull request that closes parks the boxes it left unchecked ("Rituals", above).
- **Untrusted text.** Anyone can open an issue on a public repository, so a title is never Markdown or a component block: the app shows it as plain text, and the briefing quotes it and tells the agent it is data. The Worker keeps a title to one line of at most 200 characters, without control or format characters, and keeps only links into the repository.
- **The check.** The route needs no admin token: it is under `/api/public/`, and it verifies the `X-Hub-Signature-256` HMAC of the raw body with `GITHUB_WEBHOOK_SECRET` (`crypto.subtle.verify`, which compares in constant time). Without the secret it refuses every delivery with a 503. It answers a `ping`, takes `issues` and `pull_request` deliveries for any repository a project lists, and the `check_run` deliveries of Workers Builds on `main`, and answers anything else with a 204. One secret serves the app's webhook and every repository's. The room keeps each `X-GitHub-Delivery` id for 7 days, so a redelivery changes nothing. It also keeps a name for each change, built from the payload (`sameAs` in `worker/crew/github-log.ts`: the event, action, repository, number and `updated_at`, or a build's Worker, commit, time and outcome), so the same change delivered through two webhooks, with two delivery ids, is taken once.

The deliveries come through the GitHub App's own webhook ("GitHub: milestones and epics", above): GitHub sends it the subscribed events of every repository the app is installed on, so a repository added to the installation needs no setup of its own. To set it up, once:

1. Make a secret, and keep it for step 2:

   ```bash
   openssl rand -hex 32
   ```

2. On GitHub, open the app's page (**Settings › Developer settings › GitHub Apps › (the app) › General**). Under **Webhook**, tick **Active**, set **Webhook URL** to `https://ready.emju.in/api/public/github/webhook` and **Webhook secret** to the secret, and save.
3. Under **Permissions & events**, set **Repository permissions › Checks** to **Read-only**, which **Check run** needs. Under **Subscribe to events**, tick **Check run**, **Issues** and **Pull request**, and save. GitHub then asks the installation to accept the new permission: open **Settings › Applications › Installed GitHub Apps › (the app)**, and accept it.
4. On that installation page, under **Repository access**, choose **All repositories**, which covers repositories you create later, or **Only select repositories** with every repository a project lists.
5. Set the same secret on the Worker:

   ```bash
   pnpm exec wrangler secret put GITHUB_WEBHOOK_SECRET
   ```

The app's **Advanced** tab lists its recent deliveries, with a button to send one again.

The alternative is a webhook on each repository, with the same secret: open the repository's **Settings › Webhooks › Add webhook**, set **Payload URL** to `https://ready.emju.in/api/public/github/webhook`, **Content type** to `application/json` and **Secret** to the secret, choose **Let me select individual events**, tick **Check runs**, **Issues** and **Pull requests**, and untick **Pushes**. The Worker reads both kinds of delivery alike. While a repository has both, each change arrives twice, with two delivery ids, and the room takes it once, so you can switch from one to the other without a gap: turn the app's webhook on, check that its deliveries arrive, then delete the repository's webhook.

When you add a repository to a project, on the Projects page: if the app is installed on selected repositories only, add it there (**Settings › Applications › Installed GitHub Apps › (the app) › Configure**), and create its `from-crew` label. The next hourly cron fills its list.

A preview runs no crons, and GitHub's webhook points at production only, so a preview's project rooms get no lines. Leave `GITHUB_WEBHOOK_SECRET` out of the previews' base configuration: without it a preview refuses every delivery. Locally, put `GITHUB_WEBHOOK_SECRET=<any string>` in `.dev.vars`, and post a delivery signed with it to `/api/public/github/webhook` on the dev server.

### Checking a merged pull request

When a merged pull request's ticks first turn blue, its commit is live, and the room offers a browser check of it to Miles (`product-1`, `VERIFY_AGENT` in `shared/verify.ts`), who keeps the plan and knows what the change was for. Nobody wakes for a merge. The offer waits in a "Merged and live" section of Miles's briefing, so it rides along with his next run, such as the daily one at 07:00 UTC; several merges arrive together. Only a merge from the last two days is offered, and only for a project with an https URL on the Projects page, since that is where the browser looks.

For each offer, Miles decides:

- `plan_verification` writes what the change should have made true as a short plan: visit a path on the project's site (from the root of its URL's origin, whatever path the URL has), expect some text (or its absence), click or type into an element found by its visible text, its `data-testid` or a CSS selector, and take a screenshot, in a phone or desktop frame. A plan has at most 12 steps (`VERIFY_STEPS_MAX`) and starts with a visit.
- `skip_verification` records that the change is not worth checking, with a one-line reason, such as "Only tests changed". An offer no one decides on in 3 days is skipped (`VERIFY_OFFER_DAYS`).

The room then runs the plan in a browser, in the background, and keeps the result of each step, with the screenshots in the image store. A failure posts a "Browser check failed" card in the project's room, which wakes nobody. A pass posts nothing. Either way, the pull request's line shows the outcome beside its ticks: a dashed circle while Miles decides, a spinner while the browser runs, a green check for a pass, a red cross for a failure, and a grey dash for a skip, with the reason on hover. Click it for the report: the plan, each step's outcome and the screenshots, and "Verify again". Miles hears each outcome on his next run, under "Checked since your last run".

**Verify this.** A merged line with blue ticks and no check yet has a "Verify this" button beside them; until the ticks are blue, production still runs the build before the merge, so there is nothing to check yet. It records an offer marked as asked for by you, which Miles's briefing lists first, and wakes Miles for it, within the hourly limit on wakes (`AGENT_WAKES_PER_HOUR`); past the limit, it waits for his next run. Asking again while a check waits wakes nobody.

**What keeps the browser on your site.** A plan is written by a model that has read a pull request's title and body, which anyone can write on a public repository, so the room treats it as untrusted input:

- Every visit must resolve to the project's own origin, over https: a path, or a whole URL on it. The room refuses a plan that leaves it, and Miles hears why.
- The browser aborts any navigation of the page to another origin, redirects included, and fails the step with the host it tried to reach. A page the site opens in a new tab is closed at once, and dialogs are dismissed.
- Each step has 15 seconds (`VERIFY_STEP_MS`) and a run 120 (`VERIFY_RUN_MS`). The browser takes one check at a time, and at most 6 plans an hour run (`VERIFICATIONS_PER_HOUR`).
- The browser is signed out, as Keiko's is. A step that lands on a sign-in page, or answers 401 or 403, fails with a reason that says so. A plan types only what a visitor would; there is no way to give the browser a password.

A preview of the site is not checked: only the project's URL is.

**How it runs.** `worker/verify/` holds it. The plan's shape (`VerifyPlanSchema`) says nothing about the browser. An executor walks a plan and answers one outcome per step (`VerifyExecutor` in `worker/verify/executor.ts`); the one there is on Browser Rendering, through `@cloudflare/puppeteer` (`worker/verify/browser-executor.ts`), the same `BROWSER` binding Keiko's screenshots use. The room keeps each check in its `verification` table, runs a plan with the Agents SDK's `schedule()`, so a check outlives the run that planned it, and fails a run it lost. The hourly cron skips stale offers and drops checks older than 90 days, the time a line shows its ticks. Removing a project removes its checks. Screenshots are kept 30 days, like paintings.

Locally, Browser Rendering runs the checks in the Chrome miniflare downloads (`CI=1 pnpm dev`). A dev build also lets a project's URL be `http://localhost`, so a check can run against a page on your machine; a production build allows https only. The dev server never serves `version.json`, so for blue ticks, point the project at a local server that answers `/version.json` with the merged commit, and post the merge and its Workers Builds check run to the webhook.

## Commands

```bash
pnpm dev           # the app and the Worker, one Vite server at http://localhost:5174
pnpm check         # typecheck the app, and the Worker with .flue/
pnpm test          # unit tests
pnpm lint          # oxlint, then eslint
pnpm format        # oxfmt
pnpm build         # production build: dist/client (the app) and dist/ready_room (the Worker)
```

`vite dev` runs the Worker in workerd through `@cloudflare/vite-plugin`, so the app, `/api`, the crew room's WebSocket and the agents share one origin, as in production.

## Local development

The Worker reads `.dev.vars`, copied from `.dev.vars.example`. The dev server has no Cloudflare Access in front of it, so `DEV_ADMIN_EMAIL` says who you are; the Worker honours it only for a request to `localhost`. `IMAGE_URL_SECRET` and `GITHUB_WEBHOOK_SECRET` are any string.

The database connection is the Hyperdrive binding's `localConnectionString` in `wrangler.jsonc`, which points at a local Sunlo Supabase as `admin_reader`. To point it elsewhere without editing the file, set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` when you start `pnpm dev`. Without that database the crew room and the workspaces work, and the Activity page and `run_sql` fail.

The `AI` binding always runs remotely, so the dev server needs `wrangler login` (or `CLOUDFLARE_API_TOKEN`), and agent runs and CLEF bill to that account. Without a login, start it with `ADMIN_REMOTE_BINDINGS=false pnpm dev`. The room and the workspaces work. CLEF leaves every message in the room, and agent runs fail at the model call. Agent behaviour is tested on a branch's preview instead ("Deploying", below).

Browser Rendering starts a Chrome that miniflare downloads. As root, as in a container, Chrome needs `--no-sandbox`, which miniflare adds when `CI` is set: `CI=1 pnpm dev`.

`worker/worker-configuration.d.ts` is generated by `wrangler types` on `pnpm install` and is not committed. Run `pnpm install` again after changing `wrangler.jsonc`. It does not know Flue's `FLUE_*` bindings, which `@flue/vite` adds at build time.

## How the code is laid out

- `src/` is the app, and `@/…` resolves to it. `src/components/ui/` is a shadcn-style kit copied from Sunlo.
- `worker/` and `.flue/` are one TypeScript project (`tsconfig.worker.json`), and import nothing from `src/` except, in tests, the Zod schemas.
- `shared/` holds what both sides need: the crew roster and the crew API's Zod schemas.
- The app's look is set out in [docs/design.md](docs/design.md). Its colours are tokens in `src/styles/theme.css` and its type in `src/styles/globals.css`.

## Deploying

The Worker is named `ready-room` and serves `ready.emju.in`. Workers Builds (Cloudflare's Git integration) builds and deploys it on every push to `main`, once the Worker's build settings point at this repository. The Worker's name in the dashboard must match `name` in `wrangler.jsonc`, or the build fails.

Every push to another branch builds a [Worker Preview](https://developers.cloudflare.com/workers/previews/) with `npx wrangler preview`, at `<preview name>.ready.emju.in`, where the preview's name is the branch's, made safe for a hostname (`fix/retired-models` is at `fix-retired-models.ready.emju.in`). The Cloudflare bot's comment on the pull request gives the exact address. The route in `wrangler.jsonc` turns this on with `previews_enabled`. Each deploy from `main` replaces the Worker's custom domains with the routes in `wrangler.jsonc`, so a domain, or a domain's Preview setting, changed only in the dashboard lasts until the next deploy.

A preview is where agent behaviour is tested, since it cannot run locally without a Workers AI login. Each preview has a `CrewRoom` and agents of its own, which start empty and are deleted with the preview, and it reads the production database through the same read-only Hyperdrive config. Its model calls are real and billed. It runs no crons, so the daily run and pruning never happen there, the weekly brief happens only when you ask for it from Riker's weekly settings, and GitHub's webhook never reaches it.

A preview takes its vars and bindings from the `previews` block, and its secrets from the previews' base configuration, which each new preview copies once when it is created. Every secret and var, where each is set and how to rotate it, and the dashboard settings to check, are in [`docs/operations.md`](docs/operations.md).

`GET /api/crew/export` downloads what the room keeps apart from its conversation, as one YAML file grouped by agent: each agent's memory, to-dos, open items and edited character, Common Knowledge, the charters, the projects, the fleet standards with each repository's adoption, the painter's styles, each document's current text, and the handbook: each document's description, place in the order, readers and suggestions. Messages, runs and pictures are left out. Open it in a signed-in browser, or use the link on the Settings page, to save a copy before anything that could start the room afresh.

`wrangler.jsonc` serves `dist/client` as static assets with an SPA fallback and runs the Worker for `/api/*`. It has no `main`: `@flue/vite` generates the Worker entry, which serves `.flue/app.ts` and exports the room and agent Durable Objects. `vite build` also writes a redirect that points `wrangler deploy` at the built config, so the deploy command needs no flags. A new agent needs a new migration entry in `wrangler.jsonc`; never edit a deployed one. The `previews` block inherits nothing from the top level, so a new var or binding goes in both places.

The Worker reaches each project's database through [Hyperdrive](https://developers.cloudflare.com/hyperdrive/): Sunlo's as `HYPERDRIVE` in `wrangler.jsonc`, and another project's as the `HYPERDRIVE_<KEY>` binding its reader names ("A project's database", above). Each Hyperdrive config holds the production connection string for its read-only role, so the Worker has no database secret of its own. Hyperdrive is required, not an optimisation: Supabase signs its database certificates with its own CA, which a Worker's TLS socket cannot verify, and from Cloudflare's network that handshake hangs rather than failing. If the database stops answering, every route that reads it returns a 500 after 15 seconds instead of hanging, and the Worker logs the reason.

GitHub issue filing needs three optional secrets, set with `wrangler secret put` or in the dashboard: `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID` and `GITHUB_APP_PRIVATE_KEY` ("GitHub: milestones and epics", above). GitHub's webhook needs `GITHUB_WEBHOOK_SECRET` ("GitHub's running log", above). Signed image links need `IMAGE_URL_SECRET` ("Images", above). Each project's feedback endpoint needs its token as `FEEDBACK_TOKEN_<KEY>` ("Feedback", above). [`docs/operations.md`](docs/operations.md) lists which of them a preview needs.
