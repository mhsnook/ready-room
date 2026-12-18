# A thread's life

The admin's threads with the crew: how they live today, the lifecycle proposed for the epic's brief and lifecycle step (#56), what the admin sees at each state, the questions that are the owner's to answer, and the build plan. Favours are not covered here: they have a model of their own (`docs/favours.md`).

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

| State  | Stored                                                                                           | Who moves it                                                          | What the admin sees                                                                                                                                                                                       |
| ------ | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open   | `closed_at` null                                                                                 | The admin and its members post (`planPost`); only the admin closes it | A tab in its room (unread dot, amber when a card waits). An Open threads row: faces, title, amber "Waiting on you" when any card in it waits, room, "Quiet N days" with "Close it?" after 3 days, "N new" |
| Closed | `closed_at`, `closed_by`; unread notes go to `memory`, and the favours asked in it close with it | Nobody: there is no reopen                                            | Read-only. Folds into "Closed this week". Still listed under Waiting on you while one of its cards waits                                                                                                  |

Whether an agent works in a thread is in the room's synced state (`statuses[agent].in` holds `thread:<root>`), which the thread's tab shows as "<name> is working…". Open threads does not read it. A thread's title is not stored: it is the first message's opening lines (`threadTitle`).

### Defects, as scenarios

1. **"Waiting on you" while the agent works (#99).** Miles brings a sketch flow card at 10:00. The admin does not pick a sketch and writes "let's try another direction" at 10:05, which wakes Miles. The row shows amber "Waiting on you" through Miles's run and after it, until someone answers the old card. The chip is `row.waiting > 0`, the count of unanswered cards (`threadCardsWaiting`), and reads nothing else.
2. **Your turn, shown as nothing.** Miles replies in words, "Which of the two do you want?", with no card. The row shows "1 new" and no chip, and the Waiting on you filter does not list it.
3. **Working is invisible in Open threads, and late everywhere.** The admin writes in a thread and goes to Open threads: the row shows nothing about the run. Even read from `statuses`, an agent turns `working` only when its run reads its context (`beginRun` in `agentContext`), after the wake has been delivered. Before that, the admin's message is in `dm_turn`, but a signal such as a card's answer (`deliver` in `.flue/crew.ts`) has no record at all until its run starts. This holds in every room, not only in threads.
4. **No answer looks like every other row.** In a shared room's thread, CLEF wakes nobody, or the woken run fails. In an agent's room the room posts "finished without a reply" in the thread, but receipts do not count as activity, and the row looks like any other open row.
5. **A thread has no title of its own (#100).** Tabs, Open threads and the address bar show the first message cut at 80 characters, and the two copies of `threadTitle` disagree on a message with only images ("(images)" in the worker, "Images" in the app).
6. **Closing keeps nothing.** Closing moves unread notes to `memory` and makes the thread read-only. No outcome, learning or leftover is kept, and a thread closed by mistake cannot be reopened.

Kept on purpose: a reply the agent was writing when the admin closed the thread is saved (`saveDmReply`), while posts and cards from the same run are refused ("The admin closed this thread."). The model keeps both.

### Where `docs/design.md` and the code disagree

- The design names the page "Open loops" and its jump "Open in Miles's DM →". The code says Open threads and "Miles's room", the vocabulary in use now. The design should change.
- The design's Open threads filters include Ready to wrap. The code has none, since threads have no stages.
- The design puts a stage chip ("Working · 2 of 5 finished") and the gear in the thread's address bar. The code has neither.
- The design shows "Waiting on you" "if it applies" without saying when; see defect 1.
- The design sends learnings to "the owner's memory" on close. A thread in a shared room has members and no owner (`agent` is null); see open question 4.
- The design's closed receipt has Reopen; see defect 6.
- The design's stage "Working" is the app's word for an agent's run; see open question 2.

## The proposed lifecycle

Three parts, kept apart so their states add rather than multiply:

- **The brief** is data on the thread: title, context, goal, finished-when, to-dos and learnings.
- **The stage** is Opened, Under way, Ready to wrap or Closed. It is not stored: it is worked out from three facts that are, so it cannot fall out of step with them.
- **What the thread waits on** is the admin, an agent's run, or nobody. It is not stored either: it reads each member's run, who wrote last, and the cards that wait, so it is right while an agent works.

### The stage

| Stage         | When                                                                      |
| ------------- | ------------------------------------------------------------------------- |
| Closed        | `closed_at` is set                                                        |
| Ready to wrap | otherwise, a wrap-up card waits (a card of kind `wrap-up` with no answer) |
| Under way     | otherwise, the brief has a goal                                           |
| Opened        | otherwise                                                                 |

```mermaid
stateDiagram-v2
    [*] --> Opened: the admin starts it, an agent takes a message to it, the coach starts the meeting
    Opened --> UnderWay: the brief gets a goal
    UnderWay --> Opened: the goal is cleared
    Opened --> ReadyToWrap: a member proposes a wrap-up
    UnderWay --> ReadyToWrap: a member proposes a wrap-up
    ReadyToWrap --> UnderWay: Keep working, or the admin writes (Opened if there is no goal)
    ReadyToWrap --> Closed: Close thread on the wrap-up card
    Opened --> Closed: the admin closes it
    UnderWay --> Closed: the admin closes it
    Closed --> UnderWay: the admin reopens it (Opened if there is no goal)
```

- A wrap-up is a card a member's run brings (`propose_wrap_up`), with two actions, Close thread and Keep working, answered through the cards' answer path. A later proposal answers the earlier one "Replaced", so one waits at most.
- The admin's message answers a waiting wrap-up "Withdrawn": a wrap-up describes the thread as it stood (open question 5). Other cards keep waiting; see open question 1.
- Closing and reopening wake nobody. Closing answers a waiting wrap-up "Closed", wherever the admin closed from. At close the room, not a run, writes the kept learnings and leftovers, and adds one receipt line to the thread saying where each went.
- Only the admin closes and reopens, as today. Meeting threads have the same stages; `close_meeting` stays the meeting's own wrap-up of the plan.

### What the thread waits on

`waitingOn` is worked out in this order:

1. Not open: on you if a card in it still waits, otherwise nothing.
2. A member's run is queued or running in the thread: **on the agent**.
3. A card waits, or an agent wrote last: **on you**.
4. Otherwise the admin wrote last and nothing runs: **no answer**.

Runs come from the room's synced state, which every browser already has. Each agent's status gains `queued` beside `in`: the conversations it has been sent a message or a signal in that no run has read yet. The room records each input where every input to an agent passes (`deliver` and `deliverDm` in `.flue/crew.ts`), as a row of its own in a new `conversation_input (agent, conversation, at)`, which `agentContext` removes when a run reads that input and a failed delivery removes too. It is kept apart from `conversation_run`, whose one row per running conversation an input to a busy conversation must not touch. `settleStatus` sends both lists. This fixes defect 3 in every room, and the `thread` event carries no run state.

### Events

| Event in                              | Caused by                                                                                    | Effect                                                                                                                                        |
| ------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `open`                                | the admin (compose bar, a message), an agent (`take_to_thread`), the coach (`start_meeting`) | Wakes the room's agent, whoever CLEF names, or nobody                                                                                         |
| `post` by the admin                   | the admin                                                                                    | Wakes members as today; withdraws a waiting wrap-up                                                                                           |
| `post` by a member                    | a member's run                                                                               | The last word is the agent's; in a shared room's thread, an @mention wakes the members it names (`wakeMembers`), within the hourly wake limit |
| `briefChanged`                        | the admin from the gear, a member's run (`edit_thread_brief`)                                | Stored; a receipt line in the thread when a run made it                                                                                       |
| `cardBrought`                         | a member's run                                                                               | A card waits                                                                                                                                  |
| `wrapUpProposed`                      | a member's run (`propose_wrap_up`)                                                           | A wrap-up card waits; an earlier one is replaced                                                                                              |
| `cardAnswered`                        | the admin                                                                                    | Wakes the conversation that brought the card, while the thread is open; a dismissal wakes nobody                                              |
| `keepWorking`                         | the admin, on the wrap-up card                                                               | Wakes the member that proposed it                                                                                                             |
| `close`                               | the admin: the wrap-up card, the address bar, "Close it?" on a quiet row                     | Answers a waiting wrap-up "Closed"; kept learnings to `memory`, leftovers to where the card sends them                                        |
| `reopen`                              | the admin, from the closed receipt                                                           | Nothing else                                                                                                                                  |
| `runQueued`, `runStarted`, `runEnded` | delivery to the agent's worker, `agentContext`, `finishRun` and `failRun`                    | What the thread waits on                                                                                                                      |

| Event out                                             | Received by                                |
| ----------------------------------------------------- | ------------------------------------------ |
| a wake to a member in `thread:<root>`                 | the agent's worker                         |
| `{ type: 'thread', thread }` with the title and brief | the app, over the room's socket            |
| the agent's status, with `queued` and `in`            | the app, in the room's synced state        |
| a `memory` row for each kept learning                 | the member that wrote it (open question 4) |
| an `open_item` or a `todo` for each leftover          | the member the card names                  |
| the title and brief in `<crew-context>`               | each member's next run in the thread       |

### Stored

On `thread`, migrated in place (an appended migration; existing rows get nulls and empty lists, so every open thread starts Opened):

| Column            | Type                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `title`           | text, null: falls back to the first message                                                                              |
| `context`, `goal` | text, null                                                                                                               |
| `finished_when`   | JSON `[{ text, done }]`, default `[]`                                                                                    |
| `admin_todos`     | JSON `[{ text, done }]`, default `[]`: what the admin owes in the thread; open ones become leftovers on the wrap-up card |
| `learnings`       | JSON `[{ text, by, keep }]`, default `[]`: written to `memory` only at close, for those kept                             |
| `outcome`         | text, null: the wrap-up card's outcome, set at close                                                                     |

- An agent's to-dos in a thread are rows of `todo` with a new nullable `thread` column, so its to-dos stay in one place and its existing tools edit them. The admin's own stay in the brief, since the Kept page and the keepsakes export only hold the crew's.
- The wrap-up card is a message like any card, so whether one waits is read from the replies; `closed_at` and `closed_by` stay as they are.
- `conversation_input` records the inputs no run has read yet (see "What the thread waits on").

### What the model checks

`spec/threads/lifecycle.spock` has two members, bounds the admin's acts (posts, card answers, Keep working, reopens) at three and the members' @mentions of each other at two. A wrap-up only waits while the thread is open; a closed thread wakes nobody; the waiting chip never says "on you" while a member's run is queued or running (#99, which holds by the order of `waitingOn`'s checks); once the admin stops, every run ends and the thread rests (liveness, which fails without fairness on a run's end); and from every state the admin can still close the thread.

The model's first version also ran these steps with today's chip (`row.waiting > 0`), and spock's shortest counterexamples were defects 1 and 2: the admin writes, the agent brings a card and is still running, and the row says "Waiting on you"; an agent takes its message to a thread, nothing runs, and the row says nothing. As in the favours spec, those models were not kept, since phase 2 replaces the chip they check.

## The visible states

Two marks on a thread, each its own component with its own `data-state`: the stage chip (four states) and the waiting chip (four). A designer draws one mockup for each, plus the wrap-up card's and the receipt's, rather than one for every combination. The Open threads row is drawn once, composing the two chips.

### The stage chip

In the address bar after the agents' avatars, on each Open threads row after the project, and on "Threads in this room".

| `data-state`    | The stage chip                                                                                            | The Open threads row                                                                                      | The wrap-up card                         | The closed receipt                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `opened`        | Outlined grey "Opened". In the address bar, the gear next to it carries a dot: the thread has no goal yet | The grey chip; no finished-when segments                                                                  | None, or an answered one in the thread   | None                                                                                                   |
| `under-way`     | Outlined blue "Under way", then "· 2 of 5 finished" when the brief has a finished-when list               | The chip, then one segment per finished-when item, filled blue when done                                  | None, or an answered one in the thread   | None                                                                                                   |
| `ready-to-wrap` | Filled light blue (#dcecfb, #1d4f80 text) "Ready to wrap"                                                 | The chip and the segments; listed under the Ready to wrap filter                                          | `waiting`                                | None                                                                                                   |
| `closed`        | Grey "Closed" with a check                                                                                | Folded into "Closed this week", unless a card still waits, then listed under Waiting on you with the chip | `closed`, if it was closed from the card | Under the thread's first message in its room, and at the end of the thread in place of the message box |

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

A card in the thread from the member that proposed it, as wide as other cards. Every state but `waiting` is an answer, shown as answered cards are.

| `data-state`   | Shows                                                                                                                                                                                                                                                                                                     |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `waiting`      | "Ready to wrap" as its header. The outcome in a sentence or two. The finished-when list with each item ticked or not. Learnings, each with a checkbox, ticked by default. Leftovers, each with where it goes: a member's open item, a member's to-do, or dropped. Close thread (primary) and Keep working |
| `kept-working` | Collapsed to one line: "Kept working, <time>"                                                                                                                                                                                                                                                             |
| `closed`       | Collapsed to one line: "Closed, <time> · 2 learnings kept · 1 leftover to Miles"                                                                                                                                                                                                                          |
| `withdrawn`    | Collapsed to one line, muted: "Withdrawn: the thread went on", or "Replaced by a later wrap-up"                                                                                                                                                                                                           |

### The closed receipt

| `data-state` | Shows                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wrapped`    | A check, the title, how long it was open ("4 days"), the counts (messages, cards, documents), the outcome from the wrap-up card, then Read the thread and Reopen |
| `closed`     | The same without an outcome, in whose place, muted: "Closed without a wrap-up"                                                                                   |

## Open questions

1. **What "Waiting on you" means (#99).** Recommended: nothing runs in the thread, and either a card waits or an agent wrote last. While a member's run is queued or running, the row shows "<name> working…" instead, even if an old card waits. A card the conversation has moved past keeps waiting (it may be a pull request to approve), and keeps its own amber.
2. **The stage "Working" and an agent working.** The app already says "working" for runs. Recommended: call the stage "Under way" in the chip and the brief's lifecycle strip, and keep "working…" for runs only.
3. **Who writes the brief.** Recommended: members write every field directly with `edit_thread_brief`, and each change adds a receipt line to the thread ("Miles set the goal"), so the admin sees it and can edit it back. An agent sets the title only while it is unset, so it never renames the admin's title (#100's "an agent could propose a title").
4. **Where kept learnings go when a thread has several members.** Recommended: to the memory of the member that wrote the learning; a learning the admin wrote goes to every member.
5. **Whether the admin's message withdraws a waiting wrap-up.** Recommended: yes; a wrap-up describes the thread as it stood, and answering the card is the way to close from it.

## The build plan

Phase 2 is three pull requests, built on what is now on main: favours out of `thread` and `scripts/check-spec.sh` (#105), and threads with several agents (#94).

1. **The stored data, the title and what a thread waits on (#99, #100).** The migration above. `conversation_input`, written at `deliver` and `deliverDm`, and `queued` in the agent's status. `worker/crew/thread-lifecycle.ts` with a pure `step(thread, event)` that follows the spec, and the room's thread methods as the only writers of the new columns; its tests write traces to `spec/threads/traces/`, checked against a `module_trace` model, and `scripts/check-spec.sh` checks them too. `stageOf` and `waitingOn` in `shared/crew.ts`; the waiting chip on Open threads rows and the tab's dot, and the Waiting on you filter, read `waitingOn`. Rename from the address bar and Open threads (`PUT /api/crew/threads/:root/title`); one `threadTitle`, in `shared/`; the title in `<crew-context>`. A component test renders every `data-state` of the waiting chip and no other.
2. **The brief behind the gear and the stage chip.** The gear opens the brief: context, goal, finished-when, to-dos and learnings, with the stage strip across its top (`PUT /api/crew/threads/:root/brief`). The `edit_thread_brief` tool and its receipt lines; the brief in `<crew-context>`. The stage chip in the address bar, on Open threads and on "Threads in this room", with finished-when segments, and the Ready to wrap filter. `docs/design.md` updated to the stage names and the vocabulary in use.
3. **The wrap-up card and the closed receipt.** `propose_wrap_up` and the `wrap-up` card kind, answered with Close thread or Keep working, and answered "Withdrawn" or "Replaced" by the room. Closing writes kept learnings to `memory` and leftovers to `open_item` or `todo`, stores the outcome, and adds the receipt line. The receipt under the first message and at the thread's end, and Reopen (`POST /api/crew/threads/:root/reopen`). An end-to-end test on the scripted model: propose, keep working, propose again, close, reopen. README and `docs/architecture.md` describe the lifecycle.
