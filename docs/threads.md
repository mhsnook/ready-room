# Threads

A thread is a conversation the admin has with the crew, in the room it lives in: a row of `thread`, its members in `thread_member`, its first message in the room's timeline and its replies in place `thread:<root>`. Each member has a Flue conversation of its own in it, also `thread:<root>`. README ("Threads", "Open threads") describes what the admin sees; this document is the state model threads are built from, and how it is checked.

- `worker/crew/thread-lifecycle.ts`: the lifecycle (`step`).
- `worker/crew/threads.ts`: the `thread` table's queries, and its brief.
- `shared/crew.ts`: what a thread waits on (`waitingOn`), its stage (`stageOf`), its title (`threadTitle`), and the wrap-up card's state (`wrapUpState`).
- `src/components/crew/wrap-up-card.tsx` and `closed-receipt.tsx`: the wrap-up card and the closed receipt.
- `worker/crew/thread-items.ts`: the items a closed pull request left in its follow-up thread (`step`), and `worker/crew/parked.ts`, their table.
- `src/components/crew/thread-items.tsx`, `outcome-fields.tsx` and `item-state.tsx`: the items in the thread's sidebar, the outcome picker, and an item's state.
- `spec/threads/lifecycle.spock` and `spec/threads/items.spock`: the models of a thread and of its items.
- `spec/threads/traces/` and `spec/threads/item-traces/`: runs of the modules' tests, each checked against its model.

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
3. A card waits, an item its pull request left waits for an outcome ("A pull request's items", below), or an agent wrote last: it waits on the admin (`you`).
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
- **Learnings**: each with its text, who wrote it, its target, an agent (for its `memory`) or a project (for its rules), and `keep`, ticked to start. Only the admin changes `keep`; an agent's edit leaves it as it was. Nothing is written to a target until the admin closes the thread from a wrap-up card, and then only the learnings they left ticked there ("Closing and reopening", below).

An agent names the thread only while it has no title; the admin renames it from the address bar or in the brief. A run's edits are in the receipt that ends the run in the thread, with its other workspace edits, an entry for each change ("set the goal: …", "ticked "…" in Finished when"). A receipt is not a word, so an edit leaves whose move it is where it was. A member's edit that changes the brief withdraws a waiting wrap-up ("The wrap-up", below). The admin's own edits add no receipt. `step` refuses an edit from outside the thread, to a closed thread, or with a learning for a project the room does not have, and the room checks every edit against `BriefEditSchema`, whichever way it came. Each member's run reads the brief and the stage in its `<crew-context>`.

## The stage chip

The chip shows `stageOf`, one state each, as `data-state`: `opened` (outlined grey), `under-way` (outlined blue, then "· 2 of 5 finished" when the brief has a finished-when list), `ready-to-wrap` (filled light blue) and `closed` (grey, with a check). It sits in the address bar after the project, before the gear, which carries a dot while the thread is Opened; and on each row of Open threads and "Threads in this room", after the project, with a segment for each finished-when item, filled when done. The Ready to wrap filter lists the rows whose chip says so. `src/components/crew/stage-chip.test.tsx` checks that the chip renders every state of the spec's `Stage` but `NotStarted`, and no other.

A thread is Ready to wrap while a card of kind `wrap-up` waits in it.

Beside the chip, "3 to decide" counts the items its pull request left that wait for an outcome (`toDecide` on the thread), in the address bar, on each row and in the thread's footer in its room.

## The wrap-up

A member's run proposes closing its thread with `propose_wrap_up` (`proposeWrapUp` on the room), which brings a card of kind `wrap-up` into the thread. Its body is the outcome, a sentence or two, and its `wrapUp` holds the brief's finished-when list and learnings as they stood, each learning ticked as the brief kept it, and the leftovers, each with where it goes: a member's to-do, a member's open item, or dropped. The admin's open to-dos in the brief join the leftovers by themselves, as the proposer's open items. A leftover is at most 120 characters (`LEFTOVER_MAX`), what an open item's title holds, so it fits either place.

`step` keeps one wrap-up waiting at most, and the room answers each one that stops waiting:

| Answer          | Given by                                                      | Card's `data-state` |
| --------------- | ------------------------------------------------------------- | ------------------- |
| `close`         | the admin, Close thread on the card                           | `closed`            |
| `keep-working`  | the admin, Keep working on the card                           | `kept-working`      |
| `replaced`      | the room, when a member proposes another                      | `withdrawn`         |
| `withdrawn`     | the room, when the admin writes in the thread                 | `withdrawn`         |
| `brief-changed` | the room, when an agent's edit changes the brief              | `withdrawn`         |
| `closed`        | the room, when the admin closes the thread from anywhere else | `closed`            |

A wrap-up describes the thread as it stood, so the admin's message withdraws it, and so does any member's edit that changes the brief, whichever member proposed it: the card shows the brief as it was. A member's message does not, and other cards keep waiting. The edit's own run is going, so it can propose again; the tool tells it that its edit withdrew a wrap-up, and its receipt says so in the thread. The admin's own edit to the brief leaves the wrap-up waiting. That edit wakes nobody, so withdrawing the card would turn a thread that waits on the admin into one with no answer and nobody to propose again, which the model's `brief_leaves_the_turn` rules out. Keep working wakes the member that proposed it, through the card's answer, as any card's answer wakes the conversation that brought it. A wrap-up withdrawn, or closed without it, wakes nobody. When the admin's message or close did it, the proposer reads it among the admin's changes in its next run, in the thread or, once it is closed, in its own room. A wrap-up cannot be dismissed. The card is answered through the cards' answer path (`POST /api/crew/messages/:id/answer`), with Close thread's ticks as `wrapUp: { keep, leftovers }`, one tick for each learning and a place for each leftover, which must be a member of the thread.

The card is in the frame every card has (`CardFrame`, `src/components/crew/card-fold.tsx`), labelled "Ready to wrap", with its own `data-state` on its body. Waiting, it shows the outcome, the finished-when list, the learnings with their targets and boxes, and the leftovers with a picker each, then Close thread and Keep working. Answered, the frame folds it to one line, which opens again: "Kept working, 10:42", "Closed, 10:42 · 2 learnings kept · 1 leftover to Miles", "Closed, 10:42, without this wrap-up", or its answer's label, with the boxes and leftovers read-only as the room saved them. `src/components/crew/wrap-up-card.test.tsx` checks that every answer gives one of the body's four states, and renders each.

## A pull request's items

When a pull request closes, the room keeps each box it left unchecked (README, "Rituals") as an item, a row of `parked_item`, and opens a thread under the pull request's line in its project's room, which owns those items: `parked_item.thread` is its first message. An item's `state` is one of:

| State             | Shown as        | What it means                                                                  |
| ----------------- | --------------- | ------------------------------------------------------------------------------ |
| `waiting`         | To decide       | In its open thread, for the admin to settle                                    |
| `not-an-issue`    | Not an issue    | Settled: nothing to do                                                         |
| `fixed-elsewhere` | Fixed elsewhere | Settled: done, with the issue or pull request in `issue` if the admin says     |
| `filed`           | Filed           | Settled: an issue holds it, or a comment on one, and `issue` is its reference  |
| `parked`          | Parked          | On the global list, reworded if the admin likes, until it is settled there too |

```mermaid
stateDiagram-v2
    [*] --> waiting: the pull request closes
    [*] --> parked: it closes, with no line to open a thread under
    waiting --> waiting: an agent proposes an outcome
    waiting --> settled: the admin settles it, files the draft that covers it, or closes the thread from the wrap-up card
    waiting --> parked: the admin parks it, or closes the thread with it still waiting
    parked --> settled: the admin or an agent, on the list
    settled --> parked: the admin puts it on the list
    settled --> waiting: the admin puts it back, while the thread is open
    parked --> waiting: the admin puts it back, while the thread is open
    state "not-an-issue, fixed-elsewhere, filed" as settled
```

- **An agent proposes, and only the admin settles.** A member of the thread proposes an outcome with `propose_outcomes`, from any of its runs, or drafts a comment or an issue for GitHub that names the item in its `covers`. The proposal, with a reason, is on the item (`proposal`) and settles nothing; a later one replaces it. The admin accepts it or chooses another outcome in the thread's sidebar. Filing the draft settles each item it covers that is not settled yet, with the reference of what was filed, and dismissing it takes its proposal back.
- **Settling wakes nobody.** The agent a ritual told about the items hears each change once a batch, in its next run in the thread, or in its own room once the thread is closed. A wrap-up that waits goes on waiting, since its card shows the items as they are now.
- **The thread can always be closed.** The wrap-up card lists the items that still wait, each with the outcome picker, set to the proposal or else to Park it. Closing from the card needs an outcome for each, which the card keeps, and the thread's receipt line says what became of each. Closed from anywhere else, the thread sends its waiting items to the global list. Reopening leaves them as they were settled, and the admin puts back the ones to talk about again.
- **The global list** holds the parked items. There the admin settles them or puts them back, and an agent can settle one with `mark_parked`, but not put one back or change one that is settled.
- **A pull request that left nothing unchecked opens no thread and wakes nobody.** The thread opens also when no ritual is on for the project, with nobody in it, or when the hour's wakes are spent, and the ritual's agent then hears of it in its next run in its own room.
- **Closing again.** Each close of a pull request posts a line. New items go in the pull request's open thread, whichever line it is under, or else in a new thread under the latest line. When the same close is delivered again after its thread was closed, what is new goes on the list.

The top of the thread is the pull request's title, the thread's context, which the ritual asks the agent to write as a sentence or two on what the pull request did, and its link (`src/components/crew/pull-request-top.tsx`), in place of the room's one-line version.

The crew writes an item as `p#41`, its id. In a message, card or document that is a link with the item's text and state on hover. It opens the item in its thread's sidebar, or on the parked list once it is parked and its thread is closed (`?item=41` on either page). A bare `#41` is an issue on GitHub. Drafts and edits for GitHub are refused while they hold a `p#41`, as they are for the app's other links.

## Closing and reopening

Only the admin closes a thread: Close thread on a wrap-up card, Close thread in the address bar, or "Close it?" on a quiet row (`POST /api/crew/threads/:root/close`). Either way the thread turns read-only, each member's unread notes for it go to its `memory`, and the favours asked in it close. Closing wakes nobody.

Only Close thread on the wrap-up card keeps anything: ticking a learning there is the admin's sign-off, and an agent's proposal alone never writes one. The room, not a run, then:

- writes each learning left ticked, and still in the brief, to its target: a row of `memory` for an agent, which it hears of in its next briefing, or a kept rule in the project's charter (`project:<key>`), which every agent in the project reads. A learning whose text is already there is skipped, and one the admin reworded or removed from the brief after the proposal is not written, which the receipt line says. A rule that would push the project's rules past what a briefing carries (`PROJECT_RULES_MAX`) is not written, and neither is one for a project that is gone. A learning is at most 300 characters (`BRIEF_LINE_MAX`), within what `memory` and a rule hold;
- files each leftover as a `todo` or an `open_item` of the member the card names, which hears of it in its next briefing, or drops it;
- gives each item that waits the outcome the card has for it ("A pull request's items", above);
- stores the outcome, and the ticks in the brief's learnings and on the card;
- adds one receipt line to the thread, in the proposer's name, saying where each thing went: "Wrapped up: "Ask for two layouts" to Keiko's memory; "Announce it" to Miles's to-dos; dropped "Old palette"".

Closing from anywhere else answers a waiting wrap-up "Closed" and writes nothing from it, since the admin may not have read the card, sends the items that wait to the global list, and clears any outcome an earlier wrap-up left. The weekly meeting's thread closes the same way: `close_meeting` stays the meeting's own wrap-up of the plan, and the thread's wrap-up card is the admin's way to close it.

A reply an agent was writing when the admin closed the thread is still saved, while its posts, brief edits, wrap-up proposals and every other card from that run are refused ("The admin closed this thread."): sketches, paintings, SVGs, GitHub drafts, plan changes, and charter, standard and handbook proposals too. A proposal refused this way is not saved. The sketch, paint and SVG tools ask before they draw as well as when they post, so only pictures from a paint or SVG call already drawing when the thread closed are kept, on no card, and count toward the hour's limit. A card brought before the thread closed goes on waiting there, and its answer goes to the agent's `memory` conversation (`conversationOf` in `worker/crew/cards.ts`).

The admin reopens a closed thread from its receipt (`POST /api/crew/threads/:root/reopen`). It keeps its brief and its outcome, takes up at the stage its brief gives it, and wakes nobody: a member hears of it when someone next writes there.

## The closed receipt

A closed thread shows the receipt under its first message in its room, in place of the thread's footer, and at its end in place of the compose bar. Its `data-state` is `wrapped` when the thread was last closed from a wrap-up card, which left an outcome, and `closed` otherwise. It shows a check, the title, how long the thread was open, its messages, cards and the documents linked in it, and the outcome, or, muted, "Closed without a wrap-up", then Read the thread (under the first message only) and Reopen. Under a GitHub line, where a pull request's follow-ups run (README, "Rituals"), the title is the line's own. `src/components/crew/closed-receipt.test.tsx` renders both states.

## The boundary

`step` takes the thread's stored life (closed, by whom, its title and its brief) and an event, and returns the next one or a refusal, and for a brief edit, what changed in words. The room's thread methods save what it returns (`saveThread`); nothing else writes those columns.

| Event in        | Sent by                                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `post`          | the admin's message (`postToThread`), a member's post (`replyInThread`)                                                                               |
| `rename`        | `PUT /api/crew/threads/:root/title`                                                                                                                   |
| `editBrief`     | `PUT /api/crew/threads/:root/brief`, a member's `edit_thread_brief` (`editThreadBrief`)                                                               |
| `bringCard`     | a member's card of any other kind (`cardPoster`, the only way to post a card from a run)                                                              |
| `proposeWrapUp` | a member's `propose_wrap_up` (`proposeWrapUp`)                                                                                                        |
| `keepWorking`   | Keep working on the wrap-up card (`answer`)                                                                                                           |
| `close`         | Close thread on the wrap-up card (`answer`, with its outcome and ticks), or `POST /api/crew/threads/:root/close`, from the address bar or "Close it?" |
| `reopen`        | `POST /api/crew/threads/:root/reopen`, from the closed receipt                                                                                        |

An item has a `step` of its own, in `worker/crew/thread-items.ts`, which takes the item, whether its thread is open, and an event. `stepItems` on the room saves what it returns, and nothing else writes an item's state, issue, text or proposal.

| Item event in  | Sent by                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| (found)        | a closed pull request (`parkPullRequest`): `foundIn` says whether it waits in the thread or is parked                   |
| `propose`      | a member's `propose_outcomes` (`proposeOutcomes`)                                                                       |
| `draft`        | `draft_comment` or `draft_issue` with the item in `covers` (`draftForGithub`)                                           |
| `file`         | File it on that card (`fileDraft`)                                                                                      |
| `dismissDraft` | dismissing that card (`answer`)                                                                                         |
| `settle`       | `POST /api/crew/parked/settle`, from the thread's sidebar or the list                                                   |
| `putBack`      | `POST /api/crew/parked/put-back`, from the thread's sidebar                                                             |
| `reword`       | `PUT /api/crew/parked/:id`, from the list                                                                               |
| `mark`         | an agent's `mark_parked` (`markParked`)                                                                                 |
| `closeThread`  | closing the thread (`endThread`), with the wrap-up card's outcomes (`wrapUp.items` in its answer) when it is from there |

| Event out                                                                                                                   | Received by                                                     |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| whether the post wakes the members                                                                                          | `postInThread`, which says whom                                 |
| what a member's brief edit changed                                                                                          | the receipt that ends its run                                   |
| the wrap-up card it answers, and how                                                                                        | `answerWrapUp`                                                  |
| a `memory` row or a project rule for each kept learning, a `todo` or an `open_item` for each leftover, and one receipt line | the targets, and the thread; only on Close thread from the card |
| `{ type: 'thread', thread }` with the title and brief                                                                       | the app, over the room's socket                                 |
| the agent's status, with `in` and `queued`                                                                                  | the app, in the room's synced state                             |

Only members and the admin post or edit the brief, only members bring a card or propose a wrap-up, and nobody does any of them in a closed thread; a reply an agent was writing when the admin closed it is still saved.

## The waiting chip

The chip shows `waitingOn`, one state each, as `data-state`: `you` (amber "Waiting on you"), `working` ("Miles working…", with a pulsing dot), `no-answer` (muted "No answer") and `none` (nothing). It sits before the title on each Open threads row, and the thread's tab shows it as its dot: amber, pulsing blue, or the unread dot. The Waiting on you filter lists the rows whose chip says so. `src/components/crew/waiting-chip.test.tsx` checks that the chip renders every state of the spec's `WaitingOn` and no other.

## How it is checked

- `scripts/check-spec.sh`, meant as a step of CI's check job: spock checks every model in `spec/`, then checks each trace in `spec/threads/traces/` against `lifecycle.spock`'s `module_trace` model, and each in `spec/threads/item-traces/` against `items.spock`'s. `lifecycle.spock` checks that a wrap-up waits only while the thread is open, that a closed thread wakes nobody, that a closed thread takes no new card, that an edit to the brief wakes nobody and leaves whose move it is, also when it withdraws a wrap-up, that a thread is wrapped up only from a wrap-up card that waited, that the chip never says "Waiting on you" while a run is queued or running, that every run ends once the admin stops, and that the admin can always close the thread.
- `items.spock` checks that an item waits only in an open thread, so none is lost, that only a step of the admin's settles one that waits, that an agent only takes items off the list, that a proposal is only ever on an item that waits, that a thread opens only for items, and that the admin can always close it. `lifecycle.spock` knows only whether an item waits (`undecided`), which is on nobody but the admin.
- `worker/crew/thread-items.test.ts`: one test for each way through the items' model, driving their `step` and writing its trace. `worker/crew/parked.test.ts`: the table, its migration on old-shape rows, and what the agents read. `src/components/crew/thread-items.test.tsx`: the chip and the sidebar's entry render every state of the spec's `ItemState` and no other.
- `e2e/pr-follow-ups.e2e.ts`: through the room, an agent's proposal, the admin's outcomes and put-backs, both ways to close, a pull request that closes again, one that left nothing, and one with the ritual off.
- `worker/crew/thread-lifecycle.test.ts`: one test for each of the spec's actions, the goal's edits, the wrap-up, an edit to the brief while it waits, Keep working, both ways to close and reopening among them. Each drives `step` with statuses built by the room's own `settledStatus` and replies as the room stores them, asserts `waitingOn`, and writes what it read as a trace file snapshot, so a change that changes a trace shows in the diff and is checked against the model.
- `e2e/thread-lifecycle.e2e.ts`: through the room and the scripted model, an agent is queued before it runs and the thread waits on the admin once it answers; renaming, clearing, and the refusals; an agent's brief edit with its receipt, the admin's from the gear, and the refusals; a wrap-up proposed, kept working, proposed again, closed from the card with the admin's ticks, where each learning and leftover went, and the thread reopened, with nobody woken by either; a wrap-up withdrawn by another member's edit to the brief, left by the admin's, and proposed again with the edit on it; and a wrap-up withdrawn by the admin's message, and one answered "Closed" by a close from the address bar, which writes nothing.
- `e2e/run-posts.e2e.ts`: a run whose thread closes while it works has each card it brings refused, and a card brought before the close still counts and is answered in `memory`.
- `worker/crew/threads.test.ts`: reading the wrap-up that waits.
- `worker/crew/runs.test.ts`: an input stops counting as queued after `INPUT_QUEUED_MS`.
- `worker/crew/threads.test.ts`: the migration, on old-shape rows.
