# Working in this repository

Ready Room is one Cloudflare Worker (a Hono API in `.flue/app.ts` and a React app in `src/`) and one Durable Object, `CrewRoom` (`worker/crew/room.ts`). README says what the app does; `docs/` says how each part works.

## Commands

Use pnpm.

- `pnpm check`: types
- `pnpm lint` and `pnpm format:check`
- `pnpm test`: unit tests
- `pnpm test:e2e`: end-to-end tests against a scripted model
- `scripts/check-spec.sh`: the state models in `spec/` and their traces

## Before you open a pull request

- Ask whether the change carries any risk at all. If it does, run `/code-review` on `main...HEAD`, fix what matters, and run the checks again.
- If you added a fair amount of UI code, run `/simplify` too. It helps avoid duplication, and is good at spotting a component that could be reused.
- Say in the pull request that the review ran and what it found, or why the change carries no risk.
- Park what you leave unfixed in a "Follow-ups" comment on the pull request.

## How features are built

- A feature with states starts from its state model: a spec in `spec/`, a pure `step()` function that follows it, traces checked against the spec, then the room and the app.
- Each visible mark is one component with a `data-state` for each state, and a test that renders every state.
- Stored data changes through a migration in `CrewRoom`. Say in the pull request what it does to existing rows.

## Writing

- The repository is public: no real names, usernames or email addresses in code, tests, fixtures, docs or commits, and no secrets anywhere.
- A code comment is there to stop a specific wrong assumption. If a better name would do, rename instead. The reasoning behind a change goes in the commit and the pull request.
- Docs describe how things work now, and may then say where things are headed. Plans and proposals go in issues.
- The app says "threads", and "Miles's room" for an agent's own room.
