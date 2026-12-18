# A thread's life

The admin's threads with the crew: how they live today, the lifecycle proposed for the epic's brief and lifecycle step (#56), what the admin sees at each state, the questions that are the owner's to answer, and the build plan. Favours are not covered here: they have a model of their own (`docs/favours.md`, from #105).

- `spec/threads/lifecycle.spock`: the proposed lifecycle, checked with `spock check spec/`.
- Issues: #99 ("Waiting on you" while the agent is working) and #100 (rename a thread) belong to this step.

## Today

A thread is a row of `thread` (`worker/crew/threads.ts`) with members in `thread_member`. Its first message is in the room it lives in, its replies are in place `thread:<root>`, and each member has a Flue conversation of its own, `thread:<root>`.

```mermaid
stateDiagram-v2
    [*] --> Open: the admin starts one (compose bar, a message), an agent uses take_to_thread, the coach uses start_meeting
    Open --> Open: the admin writes (wakes the agent, or whoever CLEF names); a member replies, brings a card
    Open --> Closed: the admin closes it (Close thread in the address bar, "Close it?" on a quiet row)
```

| State  | Stored                                                | Who moves it                                                          | What the admin sees                                                                                                                                                                                       |
| ------ | ----------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open   | `closed_at` null                                      | The admin and its members post (`planPost`); only the admin closes it | A tab in its room (unread dot, amber when a card waits). An Open threads row: faces, title, amber "Waiting on you" when any card in it waits, room, "Quiet N days" with "Close it?" after 3 days, "N new" |
| Closed | `closed_at`, `closed_by`; unread notes go to `memory` | Nobody: there is no reopen                                            | Read-only. Folds into "Closed this week". Still listed under Waiting on you while one of its cards waits                                                                                                  |

Whether an agent works in a thread is in the room's synced state (`statuses[agent].in` holds `thread:<root>`), which the thread's tab shows as "<name> is working…". Open threads does not read it. A thread's title is not stored: it is the first message's opening lines (`threadTitle`).

### Defects, as scenarios

1. **"Waiting on you" while the agent works (#99).** Miles brings a sketch flow card at 10:00. The admin does not pick a sketch and writes "let's try another direction" at 10:05, which wakes Miles. The row shows amber "Waiting on you" through Miles's run and after it, until someone answers the old card. The chip is `row.waiting > 0`, the count of unanswered cards (`threadCardsWaiting`), and reads nothing else. The spec's `today_waiting_while_working` model finds the shortest case: the admin writes, the agent brings a card and keeps working.
2. **Your turn, shown as nothing.** Miles replies in words, "Which of the two do you want?", with no card. The row shows "1 new" and no chip, and the Waiting on you filter does not list it. The spec's `today_silent_on_your_turn` finds the shortest case: an agent takes its message to a thread and nothing runs.
3. **Working is invisible in Open threads, and late everywhere.** The admin writes in a thread and goes to Open threads: the row shows nothing about the run. Even read from `statuses`, an agent turns `working` only when its run reads its context (`beginRun` in `agentContext`), after the wake has been delivered. Before that, the admin's message is in `dm_turn`, but a card's answer has no record at all until its run starts.
4. **No answer looks like every other row.** In a shared room's thread, CLEF wakes nobody, or the woken run fails. In an agent's room the room posts "finished without a reply" in the thread, but receipts do not count as activity, and the row looks like any other open row.
5. **A thread has no title of its own (#100).** Tabs, Open threads and the address bar show the first message cut at 80 characters, and the two copies of `threadTitle` disagree on a message with only images ("(images)" in the worker, "Images" in the app).
6. **Closing keeps nothing.** Closing moves unread notes to `memory` and makes the thread read-only. No outcome, learning or leftover is kept, and a thread closed by mistake cannot be reopened.

Kept on purpose: a reply the agent was writing when the admin closed the thread is saved (`saveDmReply`), while posts and cards from the same run are refused ("The admin closed this thread."). The model keeps both.

### Where `docs/design.md` and the code disagree

- The design names the page "Open loops" and its jump "Open in Miles's DM →". The code says Open threads and "Miles's room", the vocabulary in use now. The design should change.
- The design's Open threads filters are All, Waiting on you, Ready to wrap, Quiet and Any room. The code has no Ready to wrap, since threads have no stages.
- The design puts a stage chip ("Working · 2 of 5 finished") and the gear in the thread's address bar. The code has neither; a thread's sidebar shows where it began, its project, cards waiting and linked documents.
- The design shows "Waiting on you" "if it applies" without saying when. The code shows it for any unanswered card, which is defect 1.
- The design sends learnings to "the owner's memory" on close. A thread in a shared room has members and no owner (`agent` is null).
- The design's closed receipt has Reopen. The code has no reopen.
- The design's stage "Working" is the word the app already uses for an agent's run ("is working…", "Working…" in the sidebar). See open question 2.

## The proposed lifecycle

Three parts, kept apart so their states add rather than multiply:

- **The brief** is data on the thread: title, context, goal, finished-when, to-dos and learnings. Editing it moves nothing, except that the first goal moves the stage from Opened to Under way.
- **The stage** is a small state machine: Opened, Under way, Ready to wrap, Closed. The admin, an agent's wrap-up card and the first goal move it.
- **What the thread waits on** is derived, never stored: the admin, an agent's run, or nobody. It reads each member's run in the thread, who wrote last, and the cards that wait, so it is right while an agent works.

### The stage

```mermaid
stateDiagram-v2
    [*] --> Opened: the admin starts it, an agent takes a message to it, the coach starts the meeting
    Opened --> UnderWay: the brief gets a goal (the admin, or a member's run)
    Opened --> ReadyToWrap: a member proposes a wrap-up
    UnderWay --> ReadyToWrap: a member proposes a wrap-up
    ReadyToWrap --> UnderWay: Keep working, or the admin writes (back to Opened if there is no goal)
    ReadyToWrap --> Closed: Close thread on the wrap-up card
    Opened --> Closed: the admin closes it
    UnderWay --> Closed: the admin closes it
    Closed --> UnderWay: the admin reopens it (Opened if there is no goal)
```

- Only a member's run proposes a wrap-up, as a card (`propose_wrap_up`). A later proposal replaces the one waiting, so one wrap-up card waits at most.
- The admin's message while a wrap-up waits withdraws it: the thread has moved past it. Open question 5.
- Closing wakes nobody. The room, not a run, writes the kept learnings and leftovers, and adds one receipt line to the thread saying where each went.
- Reopening wakes nobody either; the thread takes messages again.
- Only the admin closes and reopens, as today. Meeting threads follow the same stages; `close_meeting` stays the meeting's own wrap-up of the plan.

### What the thread waits on

`waitingOn` is worked out in this order:

1. Not open: on you if a card in it still waits, otherwise nothing.
2. A member's run is owed (woken and not started) or running in the thread: **on the agent**.
3. A card or a wrap-up waits: **on you**.
4. An agent wrote last: **on you**.
5. Otherwise the admin wrote last and nothing runs: **no answer**.

"Owed" is the room's record: a wake sent into `thread:<root>` (the admin's message, a card's answer, Keep working) until the run in that conversation ends, or the wake cannot be delivered. A card stays waiting while an agent works; it only stops outranking the run (open question 1).

### Events

| Event in                 | Caused by                                                                                    | Effect                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `open`                   | the admin (compose bar, a message), an agent (`take_to_thread`), the coach (`start_meeting`) | Opened; wakes the room's agent, whoever CLEF names, or nobody                     |
| `post` by the admin      | the admin                                                                                    | Wakes members as today; withdraws a waiting wrap-up                               |
| `post` by a member       | a member's run                                                                               | The last word is the agent's                                                      |
| `briefChanged`           | the admin from the gear, a member's run (`update_brief`)                                     | Stored; the first goal moves Opened to Under way                                  |
| `cardBrought`            | a member's run                                                                               | A card waits                                                                      |
| `wrapUpProposed`         | a member's run (`propose_wrap_up`)                                                           | Ready to wrap; the card waits                                                     |
| `cardAnswered`           | the admin                                                                                    | The answer wakes the conversation that brought the card, while the thread is open |
| `keepWorking`            | the admin, on the wrap-up card                                                               | Back to Under way (or Opened); wakes the member that proposed it                  |
| `close`                  | the admin: the wrap-up card, the address bar, "Close it?" on a quiet row                     | Closed; kept learnings to `memory`, leftovers to where the card sends them        |
| `reopen`                 | the admin, from the closed receipt                                                           | Under way (or Opened)                                                             |
| `runStarted`, `runEnded` | the agent's worker (`agentContext`, `finishRun`, `failRun`), an undeliverable wake           | What the thread waits on                                                          |

| Event out                                                 | Received by                                |
| --------------------------------------------------------- | ------------------------------------------ |
| a wake to a member in `thread:<root>`                     | the agent's worker                         |
| `{ type: 'thread', thread }` with stage, brief, owed runs | the app, over the room's socket            |
| a `memory` row for each kept learning                     | the member that wrote it (open question 4) |
| a parked item or a member's to-do for each leftover       | `parked_item`, `todo`                      |
| the title, stage and brief in `<crew-context>`            | each member's next run in the thread       |

### Stored

On `thread`, migrated in place (an appended migration; every existing row keeps working):

| Column            | Type                                                 | Existing rows                                    |
| ----------------- | ---------------------------------------------------- | ------------------------------------------------ |
| `title`           | text, null: falls back to the first message          | null                                             |
| `context`, `goal` | text, null                                           | null                                             |
| `finished_when`   | JSON `[{ text, done }]`                              | `[]`                                             |
| `todos`           | JSON `[{ text, owner: 'admin' \| CrewKey, done }]`   | `[]`                                             |
| `learnings`       | JSON `[{ text, by, keep }]`                          | `[]`                                             |
| `stage`           | `opened`, `under-way`, `ready-to-wrap`, `closed`     | `closed` where `closed_at` is set, else `opened` |
| `wrap_card`       | text, null: the waiting wrap-up card's message id    | null                                             |
| `outcome`         | text, null: the wrap-up card's outcome, set at close | null                                             |

`closed_at` and `closed_by` stay, and `stage = 'closed'` holds exactly when `closed_at` is set; the lifecycle's one writer keeps both. A new table, `thread_wake (root, agent, at)`, records each wake sent into a thread until its run starts or the wake fails, which with `conversation_run` gives the owed runs. Nothing about what the thread waits on is stored.

### What the model checks

`spec/threads/lifecycle.spock` has two members and bounds the admin's acts (posts, card answers, Keep working, reopens) at three.

- Invariants: a thread is Ready to wrap exactly when a wrap-up card waits; an Opened thread has no goal; every open thread's row says what it waits on; and it never says "on you" while a member's run is owed or running (#99).
- Step property: a closed thread wakes nobody.
- Liveness (`proposed_rests`): once the admin stops, every run ends and the thread rests, waiting on the admin or on nobody. Without fairness on a run's end, this fails.
- Branching (`proposed`): from every state the admin can still close the thread.
- `today_waiting_while_working` and `today_silent_on_your_turn` run the same steps with today's chip, and are expected to fail; their counterexamples are defects 1 and 2.

## The visible states

Two marks on a thread, each its own component with its own `data-state`: the stage chip (four states) and the waiting chip (four). A designer draws one mockup for each, plus the wrap-up card's four and the receipt's two, fourteen in all, rather than one for every combination. The Open threads row is drawn once, composing the two chips.

### The stage chip

In the address bar after the agents' avatars, on each Open threads row after the project, and on "Threads in this room".

| `data-state`    | The stage chip                                                                                            | The Open threads row                                                                                      | The wrap-up card                              | The closed receipt                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `opened`        | Outlined grey "Opened". In the address bar, the gear next to it carries a dot: the thread has no goal yet | The grey chip; no finished-when segments                                                                  | None                                          | None                                                                                                   |
| `under-way`     | Outlined blue "Under way", then "· 2 of 5 finished" when the brief has a finished-when list               | The chip, then one segment per finished-when item, filled blue when done                                  | None, or a withdrawn one in the thread        | None                                                                                                   |
| `ready-to-wrap` | Filled light blue (#dcecfb, #1d4f80 text) "Ready to wrap"                                                 | The chip and the segments; listed under the Ready to wrap filter                                          | `waiting`, the latest message from its member | None                                                                                                   |
| `closed`        | Grey "Closed" with a check                                                                                | Folded into "Closed this week", unless a card still waits, then listed under Waiting on you with the chip | `closed`, if it was closed from the card      | Under the thread's first message in its room, and at the end of the thread in place of the message box |

### The waiting chip

Left of the title on each Open threads row, and in the tab strip as the tab's dot.

| `data-state` | The waiting chip                                                                                                          | The tab's dot                 |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `you`        | Amber "Waiting on you" (#fbecd2, #6b4100), the only amber on the row                                                      | Amber                         |
| `working`    | The working agents' names, "Miles working…" or "Miles and Keiko working…", in secondary ink with a pulsing light-blue dot | Light blue, pulsing           |
| `no-answer`  | Muted "No answer", in secondary ink, with no fill                                                                         | None                          |
| `none`       | Nothing                                                                                                                   | The unread dot only, as today |

"N new" and the time stay where they are, apart from the chip: unread is about what the admin has read, and the chip is about whose move it is.

### The wrap-up card

A card in the thread from the member that proposed it, as wide as other cards.

| `data-state`   | Shows                                                                                                                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `waiting`      | "Ready to wrap" as its header. The outcome in a sentence or two. The finished-when list with each item ticked or not. Learnings, each with a checkbox, ticked by default. Leftovers, each with where it goes: parked, a member's to-do, or dropped. Close thread (primary) and Keep working |
| `kept-working` | Collapsed to one line: "Kept working, <time>"                                                                                                                                                                                                                                               |
| `closed`       | Collapsed to one line: "Closed, <time> · 2 learnings kept · 1 leftover parked"                                                                                                                                                                                                              |
| `withdrawn`    | Collapsed to one line, muted: "Wrap-up withdrawn: the thread went on"                                                                                                                                                                                                                       |

### The closed receipt

| `data-state` | Shows                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wrapped`    | A check, the title, how long it was open ("4 days"), the counts (messages, cards, documents), the outcome from the wrap-up card, then Read the thread and Reopen |
| `closed`     | The same without an outcome: the admin closed it with no wrap-up. In its place, muted: "Closed without a wrap-up"                                                |

## Open questions

1. **What "Waiting on you" means (#99).** Recommended: nothing runs in the thread, and either a card waits or an agent wrote last. While a member's run is owed or running, the row shows "<name> working…" instead, even if an old card waits. A card the conversation has moved past keeps waiting (it may be a pull request to approve), and its amber stays on the card itself.
2. **The stage "Working" and an agent working.** The app already says "working" for runs. Recommended: call the stage "Under way" in the chip and the brief's lifecycle strip, and keep "working…" for runs only.
3. **Who writes the brief.** Recommended: members write every field directly with `update_brief`, and each change adds a receipt line to the thread ("Miles set the goal"), so the admin sees it and can edit it back. An agent sets the title only while it is unset, so it never renames the admin's title (#100's "an agent could propose a title").
4. **Where kept learnings go when a thread has several members.** Recommended: to the memory of the member that wrote the learning; a learning the admin wrote goes to every member.
5. **Whether the admin's message withdraws a waiting wrap-up.** Recommended: yes, and the thread goes back to Under way; the wrap-up described the thread as it stood. Answering the card is the way to close from it.

## The build plan

Phase 2 is three pull requests, after #105 (which moves favours out of `thread` and adds `scripts/check-spec.sh`) and in step with the epic's threads with several agents, which also changes `thread`.

1. **The stored data, the title and what a thread waits on (#99, #100).** The migration above, and `thread_wake`. `worker/crew/thread-lifecycle.ts` with a pure `step(thread, event)` that follows the spec, and the room's thread methods as the only writers of the new columns. Its tests write traces to `spec/threads/traces/`, checked against a `module_trace` model, and `scripts/check-spec.sh` checks them too. `waitingOn` in `shared/crew.ts`, with the owed runs sent in the `thread` event; the waiting chip on Open threads rows and the tab's dot, and the Waiting on you filter, read it. Rename from the address bar and Open threads (`PUT /api/crew/threads/:root/title`); one `threadTitle`, in `shared/`; the title in `<crew-context>`. A component test renders every `data-state` of the waiting chip and no other.
2. **The brief behind the gear and the stage chip.** The gear opens the brief: context, goal, finished-when, to-dos and learnings, with the stage strip across its top (`PUT /api/crew/threads/:root/brief`). The `update_brief` tool and its receipt lines; the brief in `<crew-context>`. The stage chip in the address bar, on Open threads and on "Threads in this room", with finished-when segments, and the Ready to wrap filter. `docs/design.md` updated to the stage names and the vocabulary in use.
3. **The wrap-up card and the closed receipt.** `propose_wrap_up` and a card of kind `wrap-up`, answered with Close thread or Keep working; the admin's message withdraws it. Closing writes kept learnings to `memory` and leftovers to `parked_item` or `todo` (the parking workflow may change where parked ones go), stores the outcome, and adds the receipt line. The receipt under the first message and at the thread's end, Reopen (`POST /api/crew/threads/:root/reopen`). An end-to-end test on the scripted model: propose, keep working, propose again, close, reopen. README and `docs/architecture.md` describe the lifecycle.
