# Favours

A favour is a small ask from one agent to another, such as one check or one number, made with `pass_note`. It shows as a chip under the note that asked it, with the replies and the helper's steps nested under the chip. It never becomes a thread or a tab (epic #56).

This document is the state model favours are built from, the boundary around them, how the model is checked, and what the model found in the design favours had before.

- `worker/crew/favours.ts`: the lifecycle (`step`) and the `favour` table's queries.
- `spec/favours/proposed.spock`: the model `step` follows.
- `spec/favours/today.spock`: the design before this one, kept for the defects it shows (below), each model expected to fail.
- `spec/favours/traces/`: the module's runs, written by its tests and checked against the model.

```sh
scripts/check-spec.sh   # every model in spec/, and every trace against proposed.spock
```

## The favour

A favour moves when a side's run ends, not on each post. A post only records that its side posted; who is woken is decided once, at the end of the run.

```mermaid
stateDiagram-v2
    [*] --> Refused: pass_note, no wakes left this hour
    [*] --> HelperTurn: pass_note
    HelperTurn --> AskerTurn: helper's run ends, it replied
    HelperTurn --> Lapsed: helper's run ends or fails, no reply (the asker hears so)
    HelperTurn --> HelperTurn: helper's run ends with a card waiting, and the admin answers it
    AskerTurn --> HelperTurn: asker's run ends, it followed up
    AskerTurn --> Answered: asker's run ends with nothing to add
    HelperTurn --> Done: helper closes it, or the reply limit
    AskerTurn --> Done: asker closes it, or the reply limit
    HelperTurn --> ClosedWithThread: the thread it was asked in closes (nobody is woken)
    AskerTurn --> ClosedWithThread: the thread it was asked in closes
    HelperTurn --> ClosedByAdmin: the admin closes it
    AskerTurn --> ClosedByAdmin: the admin closes it
```

- Only the side whose turn it is may post. The helper hears the note, and each follow-up, in its own conversation, `favour:<root>`. The asker hears each reply in the conversation that passed the note.
- The helper's last reply is heard even when it closed the favour, unless the asker's thread has closed since.
- A card the helper brings waits in the favour. While it waits, a helper run with no reply keeps the turn instead of lapsing, and the admin's answer goes to the helper's conversation and starts its next run.
- The reply limit is 10 (`FAVOUR_REPLIES`). Cards and receipts are not replies.
- A favour costs one wake from the hourly limit when it is asked; follow-ups are free. A refused note is kept, as a refused favour, so the room shows what was not asked.

The model checks that an open favour always has a run that will move it or waits on the admin, that the two sides never hold the turn at once, that no helper is woken for a closed favour, that nobody is woken once the asker's thread has closed, that the limit holds, and that every favour ends or waits on the admin when runs finish. A helper that only ever brings cards loops for as long as the admin answers them, so the model bounds the admin's answers; the admin can close the favour instead.

## The boundary

`worker/crew/favours.ts` owns the lifecycle, and the room's favour methods are the only writers of the `favour` table.

| Events in                         | Sent by                                                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ask`                             | `pass_note` (`passNote`)                                                                                                                                                                         |
| `post { side, close }`            | `reply_to_favour`, or `post_to_room` in the helper's run (`postInFavour`)                                                                                                                        |
| `turnEnded { side, cardWaiting }` | the end of a run (`finishRun`, `failRun`), matched to the favour by the helper's conversation, or by the reply the asker's run received (`run_message`); also a wake that could not be delivered |
| `threadClosed`                    | `endThread`, for each favour asked in the thread                                                                                                                                                 |
| `adminClose`                      | `POST /api/crew/favours/:root/close`, from the chip                                                                                                                                              |

| Events out                     | Received by                                |
| ------------------------------ | ------------------------------------------ |
| a wake to one side             | the agent worker's `wake`                  |
| `{ type: 'favour', favour }`   | the app, over the room's socket            |
| one wake from the hourly limit | `takeAgentWake`, called once by `passNote` |

Other parts of the room read a favour only through what the module exports: cards count in the room a favour lives in (`favourPlacesIn`), a card's answer goes to `memory` once its favour is closed (`favourRow`), and a briefing labels a favour's note. Effort, admin notes, the checks briefing, the weekly meeting and run steps tell a favour's run by its key, `favour:<root>`. A favour's replies stay in the place under its note, `thread:<root>`, which seen-tracking and card placement already handle.

## The chip

The chip shows the spec's `view`, one state each, as `data-state`: `working` (the helper's turn, with its steps when open), `replied` (the asker's turn), `done`, `lapsed`, `closed` (with its thread, by the admin, or at the migration) and `refused`. It also marks a card waiting on the admin and the replies the admin has not read. An open favour has a close button. `src/components/crew/favour-chip.test.tsx` checks that the chip renders every state of the spec's `view` and no other. Open threads lists favours in a "Favours today" tray: open ones, those of today, and those whose card still waits.

## How it is checked

- `scripts/check-spec.sh`, meant as a step of CI's check job: spock checks every model in `spec/`, then checks each trace in `spec/favours/traces/` against `proposed.spock`'s `module_trace` model, which hides the steps the module never sees (a run starting, the hour's wakes changing). spock is fetched at a pinned version and is not a dependency of the app.
- `worker/crew/favours.test.ts`: one test for each action of the spec. Each writes its trace as a file snapshot, so a change to `step` that changes a trace shows in the diff and is checked against the model.
- `e2e/favours.e2e.ts`: the lifecycle through the room and the scripted model: a reply heard where it was asked, a lapse, a failed run, an answered favour, a follow-up, closing with the thread, and the admin closing one.
- `worker/crew/conversations.test.ts`: the migration, on old-shape rows.

## The migration

`moveFavoursOutOfThreads` runs once, in a transaction, and is safe to run again. For each `thread` row of kind `favour` it writes a closed `favour` row: closed by the helper or the asker as `closed_by` recorded, and an open one closed as `migrated`, since its helper's conversation moves from `thread:<root>` to `favour:<root>`. It moves notes kept for those conversations to `memory`, deletes the favours' `thread` and `thread_member` rows, and drops `thread_with`, `thread_closed_at` and `thread_run_at` from `message`. Replies and cards stay where they are.

## Before this change

A favour was a thread of kind `favour`, its state copied onto the note, and each post woke the other side at once. Modelled in `today.spock`, the checks found three defects, each with a shortest path:

1. A favour stalled for good when the helper's run ended or failed without a reply, or the asker heard a reply and never closed it. Nobody was woken again, and the admin could not close a favour.
2. A favour asked in a thread the admin then closed sent its replies to the asker's `memory`, which had never asked it, and stayed open.
3. An asker that followed up and closed in the same run queued a helper run on a closed favour.

The cause was in the boundary: the favour woke conversations whose state it did not track, and the thread it was asked from changed state without telling it. Writing the proposed model caught two more mistakes before any code: the asker woken in a thread closed after the helper's last reply, and a favour that lapsed while a card its helper brought still waited.

## The tools

spock (leostera/spock, 0.18) writes and checks the model. It checks every reachable state, prints the shortest path to a failure, checks liveness without Java, and checks logs of real runs against the model (`spock trace`), which is how the module's tests are tied to it. It does not draw a graph; the diagram above is drawn by hand from the model.

Also tried on this model: Quint's simulator and sunlo's state-atlas, which found the same defects and draw a graph, but check liveness only through Java; and TanStack Oracles, read about only, which tests an implementation against a model and is in alpha.

## Working with Keiko

1. The flow document starts with a table: each state the reader can tell apart, each event, and who causes it. The model is written from that table, and what the check finds comes back as plain questions.
2. One mockup for each state of the model's `view`, named after it (`favour-chip.working.html`), which the component renders as `data-state`.
3. For each change between two of those states that the reader watches or causes, one line: the model's action, what the reader sees change, and timing or focus where it matters.

## Open questions

1. A helper that answers with cards and no replies keeps a favour open for as long as the admin answers them. Should a card count toward the reply limit?
2. A card answered during the asker's turn goes to the helper's conversation, whose run may not post in the favour then. Should such an answer wait for the helper's turn, or go to the helper's `memory`?
