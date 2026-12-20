# Threads

A thread is a conversation the admin has with the crew, in the room it lives in: a row of `thread`, its members in `thread_member`, its first message in the room's timeline and its replies in place `thread:<root>`. Each member has a Flue conversation of its own in it, also `thread:<root>`. README ("Threads", "Open threads") describes what the admin sees; this document is the state model threads are built from, and how it is checked.

- `worker/crew/thread-lifecycle.ts`: the lifecycle (`step`).
- `worker/crew/threads.ts`: the `thread` table's queries, and its brief.
- `shared/crew.ts`: what a thread waits on (`waitingOn`), its stage (`stageOf`) and its title (`threadTitle`).
- `spec/threads/lifecycle.spock`: the model.
- `spec/threads/traces/`: runs of the module's tests, checked against the model.

```sh
scripts/check-spec.sh   # every model in spec/, and every trace against its model
```

## Three parts

The model keeps three parts apart, so their states add rather than multiply:

- **The brief** is data on the thread: its title, context, goal, finished-when list, the admin's to-dos, learnings and outcome. Every thread has one, empty to start.
- **The stage** is Opened, Under way, Ready to wrap or Closed. It is not stored: `stageOf` works it out from whether the thread is closed, whether a wrap-up card waits, and whether the brief has a goal.
- **What the thread waits on** is the admin, an agent's run, or nobody. It is not stored either: `waitingOn` reads each agent's run, who wrote last and the cards that wait.

## What a thread waits on

`waitingOn` checks, in this order:

1. A closed thread waits on the admin if a card in it still waits, and otherwise on nobody (`none`).
2. An agent's run in the thread is queued or running: it waits on that agent (`working`).
3. A card waits, or an agent wrote last: it waits on the admin (`you`).
4. Otherwise the admin wrote last and nothing runs (`no-answer`).

The order is the point: a card the conversation has moved past keeps waiting, but the thread does not say "Waiting on you" while an agent works in it. Receipts and cards are not words: an answered card leaves the turn where it was.

Runs come from the agents' statuses in the room's synced state, which every browser has. `in` lists the conversations running now (`conversation_run`), and `queued` those that have been sent a message or a signal no run has read yet. Every message or signal to a crew conversation passes `deliver` or `deliverDm` (`.flue/crew.ts`), which has the room record it as a row of `conversation_input` (`queueInput`, or `queueDm` for the admin's message) before dispatching it, and removes it again if the dispatch fails. `agentContext`, which each run calls once for each input it reads, removes the oldest row for that conversation. A run that ends removes any row sent before it began, and a failed run removes them all, so an input that was accepted and never read does not keep the agent working. So an agent shows as working in a room, a thread or Open threads from the moment it is sent something, not only once its run starts.

An input counts as queued for ten minutes at most (`INPUT_QUEUED_MS` in `worker/crew/runs.ts`). A delivery Flue accepted starts its run within seconds, but one lost to the agent's worker being evicted never starts or settles, and nothing else would clear its row until that conversation's next run. `queueInput` schedules `inputLapsed` for when the input's ten minutes are up, which sends the agent's status again without it. The row stays for a run to take, so a run that does read the input late takes the right one.

## The title

A thread's title is `title` on its row, or, while that is null, its first message's opening line (`threadTitle`). Only the admin renames it, from the address bar (`PUT /api/crew/threads/:root/title`), and only while it is open. A blank title clears it. Agents read it in their briefing, in the thread's own section and in the list of their open threads.

## The brief

The admin edits the brief from the gear in the thread's address bar (`PUT /api/crew/threads/:root/brief`), and a member's run with `edit_thread_brief`, in that thread's conversation only. Each field given replaces the brief's, and an empty context or goal clears it.

- **Context** and **goal**: text. A goal moves the thread from Opened to Under way, and clearing it moves the thread back.
- **Finished when**: a checklist, which the stage chip counts.
- **To-dos**: the admin's own are a checklist in the brief (`adminTodos`). An agent's are rows of `todo`: `add_todo` in a thread's run files the to-do under it (`todo.thread`), and the brief lists them beside the admin's, read-only.
- **Learnings**: each with its text, who wrote it, its target, an agent (for its `memory`) or a project (for its rules), and `keep`, ticked to start. Only the admin changes `keep`; an agent's edit leaves it as it was. Nothing is written to a target yet: that is closing's work (#110).

An agent names the thread only while it has no title; the admin renames it from the address bar or in the brief. A run's edits are in the receipt that ends the run in the thread, with its other workspace edits, an entry for each change ("set the goal: …", "ticked "…" in Finished when"). A receipt is not a word, so an edit leaves whose move it is where it was. The admin's own edits add no receipt. `step` refuses an edit from outside the thread, to a closed thread, or with a learning for a project the room does not have, and the room checks every edit against `BriefEditSchema`, whichever way it came. Each member's run reads the brief and the stage in its `<crew-context>`.

## The stage chip

The chip shows `stageOf`, one state each, as `data-state`: `opened` (outlined grey), `under-way` (outlined blue, then "· 2 of 5 finished" when the brief has a finished-when list), `ready-to-wrap` (filled light blue) and `closed` (grey, with a check). It sits in the address bar after the project, before the gear, which carries a dot while the thread is Opened; and on each row of Open threads and "Threads in this room", after the project, with a segment for each finished-when item, filled when done. The Ready to wrap filter lists the rows whose chip says so. `src/components/crew/stage-chip.test.tsx` checks that the chip renders every state of the spec's `Stage` but `NotStarted`, and no other.

A thread is Ready to wrap while a card of kind `wrap-up` waits in it. Nothing brings one yet, so in practice that state and its filter are empty until the wrap-up card is built (#110).

## The boundary

`step` takes the thread's stored life (closed, by whom, its title and its brief) and an event, and returns the next one or a refusal, and for a brief edit, what changed in words. The room's thread methods save what it returns (`saveThread`); nothing else writes those columns.

| Event in    | Sent by                                                                                 |
| ----------- | --------------------------------------------------------------------------------------- |
| `post`      | the admin's message (`postToThread`), a member's post (`replyInThread`)                 |
| `rename`    | `PUT /api/crew/threads/:root/title`                                                     |
| `editBrief` | `PUT /api/crew/threads/:root/brief`, a member's `edit_thread_brief` (`editThreadBrief`) |
| `close`     | `POST /api/crew/threads/:root/close`, from the address bar or "Close it?"               |

| Event out                                             | Received by                         |
| ----------------------------------------------------- | ----------------------------------- |
| whether the post wakes the members                    | `postInThread`, which says whom     |
| what a member's brief edit changed                    | the receipt that ends its run       |
| `{ type: 'thread', thread }` with the title and brief | the app, over the room's socket     |
| the agent's status, with `in` and `queued`            | the app, in the room's synced state |

Only members and the admin post or edit the brief, and nobody does either in a closed thread; a reply an agent was writing when the admin closed it is still saved.

## The waiting chip

The chip shows `waitingOn`, one state each, as `data-state`: `you` (amber "Waiting on you"), `working` ("Miles working…", with a pulsing dot), `no-answer` (muted "No answer") and `none` (nothing). It sits before the title on each Open threads row, and the thread's tab shows it as its dot: amber, pulsing blue, or the unread dot. The Waiting on you filter lists the rows whose chip says so. `src/components/crew/waiting-chip.test.tsx` checks that the chip renders every state of the spec's `WaitingOn` and no other.

## How it is checked

- `scripts/check-spec.sh`, meant as a step of CI's check job: spock checks every model in `spec/`, then checks each trace in `spec/threads/traces/` against `lifecycle.spock`'s `module_trace` model. Those models check that a wrap-up waits only while the thread is open, that a closed thread wakes nobody, that an edit to the brief wakes nobody and leaves whose move it is, that the chip never says "Waiting on you" while a run is queued or running, that every run ends once the admin stops, and that the admin can always close the thread.
- `worker/crew/thread-lifecycle.test.ts`: one test for each of the spec's actions the room takes now, the goal's edits by the admin and by a running member among them. Each drives `step` with statuses built by the room's own `settledStatus` and replies as the room stores them, asserts `waitingOn`, and writes what it read as a trace file snapshot, so a change that changes a trace shows in the diff and is checked against the model.
- `e2e/thread-lifecycle.e2e.ts`: through the room and the scripted model, an agent is queued before it runs and the thread waits on the admin once it answers; renaming, clearing, and the refusals; an agent's brief edit with its receipt, the admin's from the gear, and the refusals.
- `worker/crew/runs.test.ts`: an input stops counting as queued after `INPUT_QUEUED_MS`.
- `worker/crew/threads.test.ts`: the migration, on old-shape rows.

The model also covers the wrap-up card, its Keep working, and reopening, which the room does not have yet. Those come next, with the closed receipt and writing kept learnings to their targets at close (#110).
