# Operations

What the Worker reads from its environment, where each value is set for production and for branch previews, how to rotate the secrets, and the dashboard settings to check after a change to any of them. No value is written here; set each one from a terminal or the dashboard.

## Production and previews

Production is the Worker `ready-room` at `ready.emju.in`, deployed by Workers Builds on every push to `main`. Every push to another branch makes or updates that branch's preview at `<preview name>.ready.emju.in` (README, "Deploying").

A preview inherits nothing from production:

- **Vars and bindings** come from the `previews` block of `wrangler.jsonc` on the preview's own branch. Change them in a commit; production picks the change up when it reaches `main`, and a preview on its branch's next push.
- **Secrets** come from the previews' base configuration, which each new preview copies once, when it is created. A change to the base configuration reaches only previews created after it. A preview that already exists keeps the values it had until you set them on it by name, or delete it and push again.

The commands, from this repository's root:

| To                                   | Command                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Set a production secret              | `pnpm exec wrangler secret put NAME`                                                                                                             |
| Set a secret in the base config      | `pnpm exec wrangler preview base-config secret put NAME`                                                                                         |
| Set a secret on one existing preview | `pnpm exec wrangler preview secret put NAME --name <branch>`                                                                                     |
| See which secrets are set            | `pnpm exec wrangler secret list`, `pnpm exec wrangler preview base-config secret list`, `pnpm exec wrangler preview secret list --name <branch>` |
| Delete a preview                     | `pnpm exec wrangler preview delete --name <branch>`                                                                                              |

`--name` takes the branch's name as Git has it (`fix/retired-models`), and defaults to the branch you have checked out. Each `put` reads the value from the terminal or from a pipe, so it never lands in your shell history. `wrangler secret put` deploys a new version of production at once; `wrangler preview secret put` makes a new deployment of that preview. The dashboard does the same under the Worker's **Settings › Variables and secrets**, with a toggle between **Production** and **Previews Base**.

## Secrets

| Secret                       | What it is for                                                                     | Production | Previews' base config                                       |
| ---------------------------- | ---------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------- |
| `IMAGE_URL_SECRET`           | Signs the `/api/public/images/` links that image models fetch (`worker/images.ts`) | Required   | Required, a different value                                 |
| `GITHUB_WEBHOOK_SECRET`      | Checks GitHub's webhook deliveries (`.flue/app.ts`)                                | Required   | Leave it out                                                |
| `GITHUB_APP_ID`              | The GitHub App the agents file and edit issues as (`worker/crew/github.ts`)        | Optional   | The same value, if previews should use GitHub               |
| `GITHUB_APP_INSTALLATION_ID` | That app's installation on the projects' repositories                              | Optional   | The same value, if previews should use GitHub               |
| `GITHUB_APP_PRIVATE_KEY`     | That app's private key, in PKCS#8                                                  | Optional   | A second key of the same app, if previews should use GitHub |
| `FEEDBACK_TOKEN_<KEY>`       | Reads a project's feedback endpoint, one per project (`worker/feedback.ts`)        | Optional   | Leave it out; set it on one preview by name to test it      |

`DEV_ADMIN_EMAIL` belongs in `.dev.vars` alone. The Worker honours it only for a request to `localhost`, so it does nothing elsewhere, and it has no place in production or the base config.

### `IMAGE_URL_SECRET`

Without it, the painter cannot pass reference images to a model, and every signed link is refused. A preview signs links to its own hostname and checks them itself, so nothing needs the two values to match, and a different value means a link signed by one is never valid on the other.

Set it, or rotate it, in each place:

```bash
openssl rand -base64 32 | pnpm exec wrangler secret put IMAGE_URL_SECRET
openssl rand -base64 32 | pnpm exec wrangler preview base-config secret put IMAGE_URL_SECRET
```

While rotating: a link signed with the old value stops working at once. Each lasts minutes and is fetched once, by the model that was given it, so at worst one painting in progress loses its references.

### `GITHUB_WEBHOOK_SECRET`

GitHub's webhook points at production only. Without the secret, the route refuses every delivery with a 503, which is what a preview should do, so leave it out of the base config.

To rotate it, generate a new value, set it on the Worker, then on GitHub:

```bash
secret_file=$(mktemp)
openssl rand -hex 32 > "$secret_file"
pnpm exec wrangler secret put GITHUB_WEBHOOK_SECRET < "$secret_file"
cat "$secret_file"
```

Paste what it prints into **Webhook secret** on the GitHub App's **General** page (or **Secret** on each repository's **Settings › Webhooks › (the webhook) › Edit**, where a repository still has its own webhook), save, then `rm "$secret_file"`. The file is outside the checkout, so it cannot be committed. While rotating: between the two saves, deliveries fail with a 401. Each failure stays under the app's **Advanced › Recent Deliveries** (or the repository webhook's **Recent Deliveries**); press **Redeliver** on each once both sides match. The room ignores a delivery it has already seen, so redelivering is safe.

### The GitHub App: `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY`

All three or none: with any one missing, no agent has GitHub tools, and each briefing says so. A preview with them files on the same public repository as production, so leave them out of the base config if a preview should never write to GitHub.

The id and the installation id are not secret, and change only if you make a new app or install it again. A GitHub App can hold several private keys at once, so give previews a key of their own: deleting it on GitHub cuts off every preview without touching production.

To set a key, generate it on the app's page (**Generate a private key**), convert it, and set it:

```bash
openssl pkcs8 -topk8 -inform PEM -outform PEM -nocrypt -in app-key.pem -out app-key-pkcs8.pem
pnpm exec wrangler secret put GITHUB_APP_PRIVATE_KEY < app-key-pkcs8.pem
```

For the previews' key, use `pnpm exec wrangler preview base-config secret put GITHUB_APP_PRIVATE_KEY` instead. Delete both `.pem` files afterwards.

To rotate a key: generate the new key, set it where the old one was set, including on each preview that should keep GitHub (`wrangler preview secret put ... --name`), and only then delete the old key on the app's page. Done in that order, nothing breaks. A preview still holding a deleted key fails each GitHub call with an authentication error until it gets the new one.

## Vars

The vars are in `wrangler.jsonc`, once under `vars` and once under `previews.vars`. Both copies must be edited together, since the previews' copy inherits nothing.

| Var                  | What it is for                                                               | Production and previews                                               |
| -------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `ACCESS_TEAM_DOMAIN` | The Access team domain the Worker checks tokens against (`worker/access.ts`) | The same                                                              |
| `ACCESS_AUD`         | The AUD tag of the Access application in front of the Worker                 | The same: one application covers both hostnames (README, "Sign-in")   |
| `CREW_MODEL`         | Janeway's model, through the `AI` binding                                    | The same; a branch may change its own copy to try a model             |
| `MODEL_COMMAND_2`    | Data's model                                                                 | As `CREW_MODEL`                                                       |
| `MODEL_PRODUCT_1`    | Miles's model                                                                | As `CREW_MODEL`                                                       |
| `MODEL_PRODUCT_2`    | Keiko's model, in pi-ai's spelling                                           | As `CREW_MODEL`                                                       |
| `CLEF_MODEL`         | The Clef decision model that routes shared-room messages                     | As `CREW_MODEL`                                                       |
| `AI_GATEWAY_ID`      | The AI Gateway every model call goes through                                 | The same, or a gateway of the previews' own to keep their costs apart |

None of them is secret. The AUD tag changes only if the Access application is made again: change both copies in the same commit, and until that commit deploys, every `/api` request answers 401. An `AI_GATEWAY_ID` other than `default` must name a gateway that already exists, or every model call fails; create the gateway first, then change the var.

## Bindings

| Binding                               | Production and previews                                                                                                                   |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `AI`, `BROWSER`                       | The same; listed in both places                                                                                                           |
| `BROWSER` checks                      | The checks of merged pull requests run on production only, since a preview gets no merged lines (README)                                  |
| `HYPERDRIVE`                          | The same Hyperdrive config (`sunlo-prod-admin-reader`), so a preview reads the production database, read-only                             |
| `HYPERDRIVE_<KEY>`                    | Another project's database reader, when it has one: listed in both places, like `HYPERDRIVE` (README, "A project's database")             |
| `CREW_ROOM` and Flue's `FLUE_*_AGENT` | Each preview gets Durable Objects of its own, empty at first. `vite.config.ts` copies the `FLUE_*` bindings into `previews` at build time |
| `ASSETS`                              | Top level only; previews get it from there                                                                                                |

A project's database reader names one of these bindings, on the Projects page. Remove a binding only after the reader that names it is set to None or another binding: until then, the reader shows as missing and its project's database tools refuse.

The database password for `admin_reader` lives in the Hyperdrive config, not in the Worker. To rotate it, change the role's password in Sunlo's database, then put the new one into the `sunlo-prod-admin-reader` config on the dashboard's Hyperdrive page (`wrangler hyperdrive update` takes the password as an argument, which stays in your shell history). Between the two steps, every route that reads the database, in production and in every preview, answers 500 after 15 seconds.

Workers Builds sets `WORKERS_CI_COMMIT_SHA` at build time, for `version.json`. `ADMIN_REMOTE_BINDINGS` and `CI` matter only to `pnpm dev` on your machine.

## Dashboard checklist

In this order. Each step says how to tell it worked.

- [ ] **Workers Builds.** Under the Worker's **Settings › Builds**: the repository is `mhsnook/ready-room`, the production branch is `main`, its deploy command is `npx wrangler deploy`, **Enable Preview Builds** is ticked, and the Preview command is `npx wrangler preview`. No "Set up Worker Previews" banner is showing; if one is, select **Set up** and **Switch to Worker Previews** (it cannot be undone). How to tell: the Cloudflare bot's comment on a pull request links to `.../ready-room/production/previews/<preview name>`, and the `main` check run named `Workers Builds: ready-room` succeeds.
- [ ] **The Access application for the app.** Under **Zero Trust › Access controls › Applications**, the application whose AUD tag equals `ACCESS_AUD` lists `ready.emju.in` and `*.ready.emju.in`. Remove `bridge.emju.in` and `*.bridge.emju.in` from it. How to tell: in a private window, `https://ready.emju.in/` and `https://anything.ready.emju.in/` both go to the `shy-snow-5265.cloudflareaccess.com` login.
- [ ] **The bypass application for `/api/public/*`.** It lists `ready.emju.in/api/public/*` and `*.ready.emju.in/api/public/*`, with a Bypass policy for Everyone. Remove the `bridge.emju.in` paths. How to tell: `curl -sI https://ready.emju.in/api/public/github/webhook` answers 404 with no `location` header, and so does the same path on a live preview's hostname. A 302 to `cloudflareaccess.com` means the path is not covered. Without the preview path, the painter's reference images fail on a preview, because the image model cannot sign in.
- [ ] **The custom domain.** After the change that adds `previews_enabled` to the route has deployed from `main`, the Worker's **Domains** tab shows `ready.emju.in` enabled for Production and Preview, no `bridge.emju.in`, and **workers.dev** and its **Preview** both off. Change these in `wrangler.jsonc`, not here: each deploy from `main` puts this tab back to what the file says. How to tell: the next push to a branch gets a bot comment with a Preview URL at `<preview name>.ready.emju.in`. The first preview's DNS record and certificate can take some minutes after its deploy.
- [ ] **Production secrets.** `pnpm exec wrangler secret list` shows `IMAGE_URL_SECRET`, `GITHUB_WEBHOOK_SECRET` and, if the agents use GitHub, the three `GITHUB_APP_*`.
- [ ] **The previews' base configuration.** `pnpm exec wrangler preview base-config secret list` shows `IMAGE_URL_SECRET` and, if previews should use GitHub, the three `GITHUB_APP_*`, and not `GITHUB_WEBHOOK_SECRET`. Previews created before this step lack them: set them by name, or delete the preview and push the branch again. How to tell: for a preview made after this step, `pnpm exec wrangler preview secret list --name <branch>` shows the same names.
- [ ] **GitHub's webhook.** The GitHub App's **General** page has **Webhook › Active** ticked, with **Webhook URL** `https://ready.emju.in/api/public/github/webhook`, not a `bridge.emju.in` address; it subscribes to **Check run**, **Issues** and **Pull request**, with **Checks: Read-only**; and it is installed on every repository a project lists. Once its deliveries arrive, no repository keeps a webhook of its own. How to tell: **Advanced › Recent Deliveries › Redeliver** on the latest delivery answers 200 or 204.
- [ ] **Workers Logs.** How to tell: the Worker's **Observability** tab shows the requests of the last few minutes, with their console output. Each preview keeps logs of its own, apart from production's; look for them from the preview's page in the Worker's **Previews** section.
- [ ] **A preview end to end.** Push a branch, open its Preview URL from the bot's comment, sign in, and @mention an agent in the Ready Room. How to tell: the agent answers, its steps show under "is working…", and the run appears in the gateway's logs. The preview's room starts empty, with none of production's messages or memories.
- [ ] **The AI Gateway.** Under **AI › AI Gateway**, a gateway named `ready-room` exists, matching `AI_GATEWAY_ID` in both `vars` and `previews.vars` of `wrangler.jsonc`. To move to another gateway, create it first, then change both copies in one commit: a deploy that names a gateway before it exists fails every model call. How to tell: after a message to an agent, the gateway's **Logs** show the model calls.

### `FEEDBACK_TOKEN_<KEY>`

One secret per project whose feedback Ready Room reads: `FEEDBACK_TOKEN_` and the project's key in capitals, with dashes as underscores (`FEEDBACK_TOKEN_SUNLO`). The Worker reads no other name for that project. Without it, the project's section of the Feedback page says the token is not set, and nothing is fetched. The project's endpoint holds the same value (`docs/feedback-endpoint.md`).

A preview with it reads strangers' feedback on the preview's hostname, so leave it out of the base config, and set it on one preview by name while you test feedback there.

To set it, or rotate it, generate a value, give it to the project's endpoint, then set it here:

```bash
secret_file=$(mktemp)
openssl rand -base64 32 > "$secret_file"
pnpm exec wrangler secret put FEEDBACK_TOKEN_SUNLO < "$secret_file"
cat "$secret_file"
```

Set what it prints as the endpoint's token in the project, then `rm "$secret_file"`. While rotating: between the two changes the endpoint refuses the old or the new token, and the Feedback page says the endpoint refused the token. Nothing is lost; the page reads again on the next load.
