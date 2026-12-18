# Favours: a state model

This is the model for rebuilding favours as inline chips (epic #56: "A favour stays small: an inline chip where it was asked, with the helper's progress under it. It never becomes a tab."). It covers how a favour works today, where it reaches into other parts of the room, the boundary a rebuilt favour should have, a comparison of the tools tried for writing the model, a proposed way of working with Keiko, and a build plan.

The specs are in `spec/favours/`:

- `today.spock`: a favour as it works on `main`, with a model for each defect below, each expected to fail.
- `proposed.spock`: the proposed favour, expected to pass.
- `Favours.qnt` and `meta.json`: the same model of today, in Quint, in the format sunlo's state-atlas reads.

```sh
npx spock-cli@0.18.0 check spec/favours/          # 7 models, under a second
```

## 1. A favour today

One favour has a lifecycle, and around it are the two agents' runs, the thread it may have been asked from, and the room's wake budget. The model keeps one favour and abstracts each neighbour to the few values the favour depends on.

| Variable  | Values                           | Stands for                                              |
| --------- | -------------------------------- | ------------------------------------------------------- |
| `fav`     | not asked, open, closed, refused | the `thread` row of kind `favour`, or the refusal       |
| `by`      | asker, helper, limit             | `closed_by`, or the reply limit (`THREAD_REPLIES`)      |
| `helper`  | idle, queued, running            | the helper's run in `thread:<root>`                     |
| `asker`   | silent, asking, memory           | which asker conversation holds a reply it has not heard |
| `parent`  | open thread, closed thread, room | where the asker passed the note                         |
| `budget`  | left, spent                      | `agent_wake` against `AGENT_WAKES_PER_HOUR`             |
| `replies` | 0 to `LIMIT`                     | replies so far, both sides (`replyCount`)               |

The events are the asker passing the note (`passNote`), each side posting or closing (`postInThread`, `planPost`), each side's run ending, the admin closing the asker's thread, and other agents using up the hour's wakes.

```mermaid
stateDiagram-v2
    [*] --> Refused: pass_note, no wakes left
    [*] --> HelperTurn: pass_note
    HelperTurn --> AskerTurn: helper posts (asker woken at once)
    AskerTurn --> HelperTurn: asker posts (helper woken at once)
    HelperTurn --> Closed: helper closes, or the reply limit
    AskerTurn --> Closed: asker closes, or the reply limit
    HelperTurn --> Stalled: helper's run ends or fails without posting
    AskerTurn --> Stalled: asker's run ends without posting or closing
    note right of Stalled: nothing leaves this state
```

The checkers found three defects in this model, each with a shortest path:

1. **A favour can stall for good.** Ask, the helper's run starts, the run ends without a reply (or fails). The favour stays open, nobody is woken, and the admin cannot close it: `closeThread` refuses a favour, and Open threads shows it as quiet with no "Close it?". The same happens when the asker hears a reply and its run ends without closing. spock also shows that "every favour eventually closes" fails even when every run is assumed to finish.
2. **A reply can reach a conversation that never asked.** Ask from a thread, the admin closes that thread, the helper replies. `conversationOf` sends a closed thread's notes to `memory`, so the asker's main conversation hears a `<thread-reply>` for a favour it has no record of asking. The favour itself stays open; closing the thread it was asked from does not close it.
3. **A helper run can be queued on a closed favour.** The asker posts a follow-up, which wakes the helper, and then closes the favour in the same run (or reaches the limit). The helper's run starts on a closed favour, and every post it makes is refused.

state-atlas also reports that the reply limit holds only because of a guard with tests (`planPost`), and that none of `passNote`'s refusals (wake budget, closed thread, a favour inside a favour, helper not started) has a test.

## 2. What a favour touches today

| Neighbour                    | Reads, writes or events                           | Where they are coupled                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The asker's conversation     | Writes: wakes it with each reply                  | `postInThread` builds the wake from the note's `message.run`; `wakeRun` routes it; `conversationOf` reroutes to `memory` once the asker's thread is closed                                             |
| The helper's conversation    | Writes: wakes it with the note and each follow-up | `passNote`, `wakeMembers`; nothing listens for the helper's run ending                                                                                                                                 |
| The thread it was asked from | Reads: refuses a note in a closed thread          | `passNote`; closing that thread (`endThread`) does not reach the favour; the thread list keeps a favour "for as long as that thread is listed" (`askedIn` in the threads query)                        |
| Threads as a whole           | A favour is a thread of kind `favour`             | Branches on the kind in `planPost`, `threadText`, `openThreadRows`, `closeThread`, `take_to_thread`, the seed and "elsewhere" queries in `room.ts`, `ThreadSchema`, `open-threads.ts`, `dm-thread.tsx` |
| The note                     | Writes: copies its state onto the message         | `message.thread_with` and `thread_closed_at`, written by `passNote` and `endThread`, read by `SideThread` and the briefing's timeline line                                                             |
| The wake budget              | Reads and writes: takes one wake per favour       | `takeAgentWake` in `passNote`; follow-ups are free, bounded by the reply limit                                                                                                                         |
| Cards                        | None directly                                     | A card the helper brings lands in the favour by `placeForRun`; its answer goes to the favour's conversation, or `memory` once closed                                                                   |
| Effort                       | Read by effort                                    | `effortForRun` reads the conversation's `favour` flag or `FAVOUR_SIGNAL`                                                                                                                               |
| Other features               | Read by them                                      | `isFavourRun` queries the `thread` table from `passNote`, `replyInThread`, the checks briefing, `adminChanged` and the weekly meeting                                                                  |
| Unread                       | App only                                          | `useThreadSeen` when the favour is expanded; `threadUnread` in Open threads                                                                                                                            |
| Steps                        | App only                                          | `run-steps.tsx` labels a run "in a favour"                                                                                                                                                             |

The defects in section 1 come from the first three rows: the favour wakes conversations whose state it does not track, and the thread it was asked from changes state without telling it.

## 3. The boundary

A favours module owns the favour's lifecycle and its storage, and talks to the rest of the room only through events.

**It owns:** a `favour` table of its own (out of `thread`), the replies in place `favour:<root>`, the helper's conversation `favour:<root>`, and the decision of who is woken and when.

**Events in:**

| Event                                                   | Sent by                                                         | Today's equivalent   |
| ------------------------------------------------------- | --------------------------------------------------------------- | -------------------- |
| `ask { asker, helper, note, askerRun, parent }`         | the `pass_note` tool                                            | `passNote`           |
| `post { favour, side, body, close }`                    | `reply_in_thread`, or `post_to_room` in the helper's run        | `postInThread`       |
| `runSettled { agent, conversation, received, outcome }` | the room's `settleRun`, with the message ids from `run_message` | none                 |
| `threadClosed { root }`                                 | `endThread` for any thread                                      | none                 |
| `adminClose { favour }`                                 | a new route, from the chip                                      | none (refused today) |

**Events out:**

| Event                                | Received by                                                                                   |
| ------------------------------------ | --------------------------------------------------------------------------------------------- |
| `wake { agent, conversation, body }` | the room's wake delivery (`wake` in `.flue/crew.ts`)                                          |
| `changed { favour }`                 | the socket push, one `favour` event type                                                      |
| `takeWake()`                         | the wake budget, called as a function the room passes in; the favour never reads `agent_wake` |

**Queries it answers** (read-only): the helper's briefing section, the asker's timeline line for a note, the favours under a message or in a room for the app.

**What nobody else does:** write to the `favour` table or a favour's replies outside `post`; read favour rows to decide their own behaviour. Effort, admin notes, the checks briefing, the weekly meeting and run steps tell a favour's run by its key, `favour:<root>`, without a query.

The favour then reads no neighbour's state. It learns that a run ended from `runSettled`, matched to the wake message the run received, and that its thread closed from `threadClosed`.

## 4. The proposed favour

The favour moves when a side's run ends, not on each post. A run that posted hands the turn to the other side; a run that posted nothing ends the favour. Every wake comes from one place, the turn's end.

```mermaid
stateDiagram-v2
    [*] --> Refused: ask, no wakes left
    [*] --> HelperTurn: ask
    HelperTurn --> AskerTurn: helper's run ends, it replied
    HelperTurn --> Lapsed: helper's run ends or fails, no reply (asker told)
    AskerTurn --> HelperTurn: asker's run ends, it followed up
    AskerTurn --> Answered: asker's run ends, nothing to add
    HelperTurn --> Done: helper closes, or the reply limit
    AskerTurn --> Done: asker closes, or the reply limit
    HelperTurn --> ClosedWithThread: the asker's thread closes (nobody woken)
    AskerTurn --> ClosedWithThread: the asker's thread closes
    HelperTurn --> ClosedByAdmin: admin closes
    AskerTurn --> ClosedByAdmin: admin closes
```

`proposed.spock` checks that an open favour always has a run that will move it, that the two sides never hold the turn at once, that the reply limit holds, that no helper is woken for a closed favour, that nobody is woken once the asker's thread is closed, and that every favour ends when runs finish. Removing either new rule (lapse, answered) makes the check fail.

While writing it, spock found a mistake in the first draft of this proposal: the helper closes the favour, the admin then closes the asker's thread, and the helper's run ending woke the asker in the closed thread. The turn's end now checks the thread.

## 5. The tools

All four were tried on this model on 18 December 2026. "Ran" means it was installed and run here; "read" means only its documentation was read.

|                   | Quint (`quint run`)                                                                | state-atlas (sunlo)                                                                                                    | spock                                                                                                          | TanStack Oracles                                                                          |
| ----------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Tried             | ran 0.35.0                                                                         | ran, from a copy of sunlo's `packages/state-atlas`                                                                     | ran `spock-cli` 0.18.0 from npm                                                                                | read only (blog, docs, one third-party guide)                                             |
| Agent writes it   | yes; needs an instance module for constants                                        | yes, in a strict subset: one record of strings and ints, no arguments, no `nondet`; two format errors on the first try | yes; typed enums, structs, action arguments; no errors on the first try; ships an agent skill (`spock skill`)  | yes, as TypeScript tests with fast-check                                                  |
| Found the defects | yes, by random simulation: all three in under 1 s, though not by the shortest path | yes, exhaustively (320 states, 20 s); also said which guards each state relies on                                      | yes, exhaustively, with the shortest path, in 0.2 s; also the liveness failure and the mistake in the proposal | not tried; it compares an implementation with a model, so it needs code first             |
| Draws a graph     | no; `--mbt` traces name the action of each step, from which a graph can be built   | yes: `atlas view` serves an explorer, and the output holds every edge                                                  | no; prints traces, and `spock trace gen` emits concrete runs as JSON lines                                     | no                                                                                        |
| Tests from it     | `--mbt` traces as fixtures                                                         | none for a Durable Object; `hammer` targets Postgres                                                                   | `spock trace` checks a JSON-lines log of real steps against the spec; `spock test` drives real code            | its purpose: generated histories run against a model and production, with mutation checks |
| Liveness          | only through `quint verify` (Java, Apalache)                                       | only with `--cross-check` (Java, TLC)                                                                                  | yes, built in                                                                                                  | no                                                                                        |
| Cost here         | 44 MB in `node_modules`, no Java                                                   | the same plus copying the package out of sunlo                                                                         | 190 MB in `node_modules` (binaries for every platform); a single binary through Cargo                          | small, alpha (0.0.1, December 2026)                                                       |

**Recommendation: spock**, as the language for this pilot's spec and its check in CI. It was the only one that checked the property the main defect breaks ("every favour ends") without Java, it gives the shortest path to each failure, and `spock trace` gives phase 2 a direct way to check the module's tests against the spec. Its weakness is the graph: the owner reads the diagrams in this document, drawn by hand from the spec's lifecycle, not a picture made by the tool. If the graph viewer of #77 matters more than liveness, state-atlas is the alternative: it can keep reading a Quint version of the spec, and `spock migrate` converts Quint to spock, so neither choice locks the other out. TanStack Oracles is a tool for testing an implementation, not for writing a spec; it may fit phase 2's tests later, and is too new to adopt now.

## 6. Working with Keiko

To try on favours next week:

1. **The model, in words first.** Keiko's flow document starts with a table: each state the user can tell apart, each event, and who causes it. The implementing agent writes the spec from that table and runs the check. What the check finds comes back to Keiko and the admin as plain questions, such as "a favour whose helper never answers stays open; what should happen?".
2. **Which states get a mockup.** One mockup for each state in the diagram in section 4 that the reader can see, not each state of the spec. For favours that is seven: the helper's turn (with live steps), the asker's turn, done, lapsed, closed with its thread or by the admin, refused, and a card waiting inside an open favour.
3. **Tying a mockup to a state.** Each mockup is named after its state (`favour-chip.helper-turn.html`), the spec names the same states in a `view` function, and the chip renders `data-state="helper-turn"`. A test checks that every state of the spec's view has a mockup and renders.
4. **Transitions.** For each edge between two of those states that the reader watches or causes, the flow document has one line: the spec's action, what the reader sees change, and timing or focus where it matters. For favours: a reply arriving, the asker's follow-up, closing, and lapsing.

## 7. Build plan for phase 2

1. `worker/crew/favours.ts`: a pure `step(favour, event)` returning the new state and the events out, following `proposed.spock`. One test per action of the spec, named after it, and a test that writes each step to a JSON-lines log that `spock trace spec/favours/proposed.spock` must accept.
2. Storage: a `favour` table, migrated in place from `thread` rows of kind `favour`; replies moved to place `favour:<root>`. Closed favours keep their history.
3. The room: `passNote`, `replyInThread` and `postInThread`'s favour paths become calls to the module; `settleRun` and `endThread` send `runSettled` and `threadClosed`; a route lets the admin close a favour.
4. The app: a `FavourChip` under the note, with the helper's steps and replies nested when expanded, one per state in section 6; Open threads lists favours in a tray of their own.
5. CI: `spock check spec/` as a step, if the owner accepts the dependency.

**Deleted:** `favour` from `ThreadKind` and `ThreadSchema`, `isFavour`, `isFavourRun` and every branch on the kind (section 2); the favour branches of `planPost` and `threadText`; `thread_with`, `thread_closed_at` and `thread` on messages, after the migration; `SideThread` and `FavourReplies` in `room-timeline.tsx`, and the favour branch of `dm-thread.tsx`; `FAVOUR_SIGNAL` and the conversation's `favour` flag, replaced by the `favour:` key; the `askedIn` query in the thread list; `Favours.qnt` and `meta.json`, if spock is chosen.

## Open questions for the owner

1. **Silence as an answer.** When the asker hears a reply and its run ends without a follow-up, the favour closes as answered. Is that right, or should it wait for an explicit close and lapse after a time?
2. **Open favours at the migration.** Move them as they are (their helper's conversation key changes, so the next run starts a new conversation from the note and replies), or close them?
3. **The tool.** spock for the check, or state-atlas for its graph viewer (section 5)?
4. **The dependency.** `spock-cli` is 190 MB through npm. Add it as a dev dependency, or only fetch it in CI?
