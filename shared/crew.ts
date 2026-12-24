import { z } from 'zod'
import { openingLines } from './blocks'
import {
	ItemOutcomeSchema,
	ListedSchema,
	SettleInputSchema,
} from './pull-request-items'
import { COACH } from './weekly-plan'
import { StatusLineSchema, WaitingBriefSchema } from './weekly'

// The crew roster and the shapes the crew API sends. Imported by the Worker
// (worker/, .flue/) and by the app (src/), so it holds no runtime-specific code.

// An agent's key is opaque and never changes: it names the agent's Durable
// Object class and its rows in the room. The keys come from the rooms the
// crew once shared (Command, Product). Roster order, which is also the order
// the app lists the crew in.
export const crewKeys = [
	'command-1',
	'command-2',
	'product-1',
	'product-2',
	'library-1',
	'learnership-1',
] as const
export type CrewKey = (typeof crewKeys)[number]

// Each agent has a room of its own, where the admin talks with it alone and
// where its cards, documents and charter live. The room's key is the
// agent's.
export const roomKeys = crewKeys
export type RoomKey = CrewKey

export const roomNames: Record<RoomKey, string> = {
	'command-1': 'Janeway, Attention',
	'command-2': 'Data, Data',
	'product-1': 'Miles, PM',
	'product-2': 'Keiko, Design',
	'library-1': 'Hoshi, Content',
	'learnership-1': 'Guinan, Growth',
}

export type CrewMember = {
	key: CrewKey
	// What the app and the other agents call it. The code never does.
	name: string
	// Before the name in the display name, as in "Capt". Null for none.
	rank: string | null
	title: string
	// Shown under the title, and read by CLEF to decide who a message is for.
	looksAfter: Array<string>
	// null for an agent that does not run on a schedule.
	schedule: string | null
	// A planned agent has a place in its room but no agent behind it yet, so
	// messages for it wait until it starts.
	active: boolean
}

export const crew: Record<CrewKey, CrewMember> = {
	'command-1': {
		key: 'command-1',
		name: 'Janeway',
		rank: 'Capt',
		title: 'Coach',
		looksAfter: [
			'What to prioritise this sprint, milestone or quarter, and why, given the admin’s time and attention',
			'The Roadmap across every product: which milestones come in which month',
			'Advice on planning: what a sprint or milestone is for, and which epic wins when they compete',
			'The horizon: the quarter, the year, and the overall strength of the company',
			'Where the admin’s attention goes, and whether it matches what matters most',
			'The weekly brief and the weekly meeting',
			'The charter: what the admin has learned about how they decide',
		],
		schedule: 'writes the weekly brief on Sunday at 04:00',
		active: true,
	},
	'command-2': {
		key: 'command-2',
		name: 'Data',
		rank: null,
		title: 'Data',
		looksAfter: [
			'Numbers from a project’s database: signups, retention, who comes back',
			'Charts, tables and explorers built from the data',
			'Questions that need careful analysis or several thinking steps',
		],
		schedule: null,
		active: true,
	},
	'product-1': {
		key: 'product-1',
		name: 'Miles',
		rank: null,
		title: 'PM',
		looksAfter: [
			'What the work is for each product: its plan of epics, grouped and ordered, serial or in parallel',
			'What is tracked and where: issues, epics and milestones on GitHub, and work with no epic yet',
			'What is done, half done or nearly done, and what is left on an epic',
			'What depends on what, and what a path needs first',
			'Drafting, filing and editing tickets, ready to build in a Claude Code session',
			'Checking a merged pull request on production',
		],
		schedule: 'runs daily at 07:00 UTC',
		active: true,
	},
	'product-2': {
		key: 'product-2',
		name: 'Keiko',
		rank: null,
		title: 'Design',
		looksAfter: [
			'Reimagining screens: several mockups that differ on purpose, for the admin to pick from',
			'How each app looks and feels, and how much it asks of people at once',
			'A design review before user-facing work is filed for building',
		],
		schedule: null,
		active: true,
	},
	'library-1': {
		key: 'library-1',
		name: 'Hoshi',
		rank: null,
		title: 'Content and docs',
		looksAfter: [
			"Documentation: a project's README, guides, help pages and changelog",
			'The content a project publishes: what is missing, duplicated or out of date',
			'What people write and post in a project, and personal data they post by mistake',
		],
		schedule: null,
		active: false,
	},
	'learnership-1': {
		key: 'learnership-1',
		name: 'Guinan',
		rank: null,
		title: 'Growth and users',
		looksAfter: [
			'Signups, invites and where new people come from',
			'Who uses each project, and what they ask for',
		],
		schedule: null,
		active: false,
	},
}

// owner/name on GitHub. GitHub compares them without case.
export const RepoSchema = z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'owner/name')
export const PROJECT_REPOS_MAX = 5
export const sameRepo = (a: string, b: string) =>
	a.toLowerCase() === b.toLowerCase()

// An app the admin builds. `key` is how tools and links name it; `repos` are
// its repositories on GitHub, the main one first; `url` is where it runs. The
// description is what every agent reads about it at the top of every run.
export const ProjectSchema = z.object({
	key: z
		.string()
		.regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'Lowercase letters, digits and dashes')
		// The Ready Room's name where agents name a shared room.
		.refine((key) => key !== READY_ROOM, 'Taken by the Ready Room'),
	name: z.string().trim().min(1).max(80),
	repos: z
		.array(RepoSchema)
		.max(PROJECT_REPOS_MAX)
		.refine(
			(repos) =>
				new Set(repos.map((repo) => repo.toLowerCase())).size === repos.length,
			'A repository is listed twice'
		),
	url: z.url({ protocol: /^https?$/ }).nullable(),
	description: z.string().trim().max(600),
})
export type ProjectType = z.infer<typeof ProjectSchema>

// A bare "#854" in a project's room, and "<key>#854" anywhere, mean the
// project's main repository.
export const mainRepo = (project: Pick<ProjectType, 'repos'>) =>
	project.repos[0] ?? null

export const crewList = crewKeys.map((key) => crew[key])

export const displayName = (agent: CrewKey) => {
	const { rank, name } = crew[agent]
	return rank ? `${rank} ${name}` : name
}

export const isRoomKey = (value: string): value is RoomKey =>
	(roomKeys as ReadonlyArray<string>).includes(value)

export const roomOf = (agent: CrewKey): RoomKey => agent

// A shared room is one the whole crew reads, where CLEF decides who a
// message wakes: the Ready Room, which is about every project at once, and
// one room for each project.
export const READY_ROOM = 'ready'
export const SharedPlaceSchema = z.union([
	z.literal(READY_ROOM),
	z.templateLiteral(['project:', z.string().regex(/^[a-z0-9][a-z0-9-]*$/)]),
])
export type SharedPlaceType = z.infer<typeof SharedPlaceSchema>
export type ProjectPlaceType = Exclude<SharedPlaceType, typeof READY_ROOM>
export const projectPlace = (key: string): ProjectPlaceType => `project:${key}`
export const projectOfPlace = (place: string) =>
	place.startsWith('project:') ? place.slice('project:'.length) : null
export const isSharedPlace = (place: string): place is SharedPlaceType =>
	SharedPlaceSchema.safeParse(place).success

// Where a message lives: a shared room, or one subject's room.
export const PlaceSchema = z.union([
	SharedPlaceSchema,
	z.templateLiteral(['room:', z.enum(roomKeys)]),
])
export type PlaceType = z.infer<typeof PlaceSchema>
export const isPlace = (place: unknown): place is PlaceType =>
	PlaceSchema.safeParse(place).success

// A thread's replies live in a place of their own, named for the thread's
// first message, so no query of a room's timeline meets them.
export const ThreadPlaceSchema = z.templateLiteral(['thread:', z.string()])
export type ThreadPlaceType = z.infer<typeof ThreadPlaceSchema>
export const threadPlace = (root: string): ThreadPlaceType => `thread:${root}`

export const MessagePlaceSchema = z.union([PlaceSchema, ThreadPlaceSchema])
export type MessagePlaceType = z.infer<typeof MessagePlaceSchema>
export const isThreadPlace = (
	place: MessagePlaceType
): place is ThreadPlaceType => place.startsWith('thread:')

// The thread's root, for a thread's place or its conversation's key.
export const threadRootOf = (key: string) =>
	key.startsWith('thread:') ? key.slice('thread:'.length) : null

export const placeOf = (room: RoomKey): PlaceType => `room:${room}`
// The room a place is, or null for a shared room.
export const roomOfPlace = (place: string): RoomKey | null => {
	const room = place.slice('room:'.length)
	return place.startsWith('room:') && isRoomKey(room) ? room : null
}

export const isCrewKey = (value: string): value is CrewKey =>
	(crewKeys as ReadonlyArray<string>).includes(value)

// A message's author: a crew key, or this for an admin.
export const adminAuthor = (uid: string) => `admin:${uid}`
export const isAdminAuthor = (author: string) => author.startsWith('admin:')

// The handle people and agents write for a crew member: its name, lower-cased,
// with only letters, digits and hyphens kept.
export const handleOf = (agent: CrewKey) =>
	crew[agent].name.toLowerCase().replace(/[^a-z0-9-]/g, '')

const APOSTROPHE = /['’]/

// A crew member answers to its handle and to its key. A possessive resolves
// too, so "keiko's" reaches Keiko.
export function resolveHandle(handle: string): CrewKey | null {
	const name = handle.toLowerCase()
	if (isCrewKey(name)) return name
	const joined = name.replace(new RegExp(APOSTROPHE, 'g'), '')
	const named = crewKeys.find((key) => handleOf(key) === joined)
	if (named) return named
	return APOSTROPHE.test(name) ? resolveHandle(name.split(APOSTROPHE)[0]) : null
}

// Every crew member the text @mentions, in roster order. The @ must start a
// word, so the domain of an email address is not a mention.
const MENTION = /(?<![\w.])@([a-z][a-z0-9-]*(?:['’][a-z0-9-]+)?)/gi
const handlesIn = (text: string) =>
	[...text.matchAll(MENTION)].map((match) => match[1].toLowerCase())

export function mentionedCrew(text: string): Array<CrewKey> {
	const named = new Set(handlesIn(text).map(resolveHandle))
	return crewKeys.filter((key) => named.has(key))
}

// A trailing "..." or "…" means "more is coming": CLEF never wakes anyone
// for it, and the next message that does wake someone carries it along.
export const endsWithEllipsis = (text: string) => /(\.\.\.|…)\s*$/.test(text)

// The handles that address the whole crew. No crew member's handle, key or
// room may be one of these (roster.test.ts checks).
export const EVERYONE_HANDLES = ['channel', 'crew', 'everyone', 'all'] as const

const everyoneHandles: ReadonlySet<string> = new Set(EVERYONE_HANDLES)

export const mentionsEveryone = (text: string) =>
	handlesIn(text).some((handle) =>
		everyoneHandles.has(handle.split(APOSTROPHE)[0])
	)

export const RoutingSchema = z.object({
	// "route", "reply" and "everyone" all wake `agents`: "reply" answers
	// whoever wrote last where it is, and "everyone" is a message to the
	// whole crew, which wakes only the agents CLEF says it needs.
	kind: z.enum(['stack', 'room', 'route', 'reply', 'everyone']),
	agents: z.array(z.enum(crewKeys)),
	// Who decided: a fixed rule ("..." or an @mention), the CLEF model, or
	// the admin, by changing the chip before sending.
	by: z.enum(['rule', 'model', 'you']),
})
export type RoutingType = z.infer<typeof RoutingSchema>

// The started agents among `agents`, once each, in roster order. A planned
// agent cannot wake yet.
const activeAmong = (agents: ReadonlyArray<CrewKey>) =>
	crewKeys.filter((key) => agents.includes(key) && crew[key].active)

export const activeCrew = activeAmong(crewKeys)

// A routing that wakes the started agents among `agents`. When none of them
// can wake, the message waits in the room.
function wakeRouting(
	kind: 'route' | 'reply' | 'everyone',
	agents: ReadonlyArray<CrewKey>,
	by: RoutingType['by']
): RoutingType {
	const active = activeAmong(agents)
	return active.length
		? { kind, agents: active, by }
		: { kind: 'room', agents: [], by }
}

export const routeTo = (
	agents: ReadonlyArray<CrewKey>,
	by: RoutingType['by']
) => wakeRouting('route', agents, by)

export const replyTo = (agent: CrewKey, by: RoutingType['by']) =>
	wakeRouting('reply', [agent], by)

export const everyoneTo = (
	agents: ReadonlyArray<CrewKey>,
	by: RoutingType['by']
) => wakeRouting('everyone', agents, by)

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' })

// "Capt Janeway, Data, and Miles".
export const crewNames = (agents: ReadonlyArray<CrewKey>) =>
	listFormat.format(agents.map(displayName))

// An author who is a started agent, who can be woken.
export const activeAgent = (author: string | undefined): CrewKey | null =>
	author && isCrewKey(author) && crew[author].active ? author : null

// The started agent that wrote last in `messages`, oldest first, whom
// CLEF's "reply" wakes. The room reads the same from its tables
// (lastSpeaker in worker/crew/room.ts).
export const lastSpeakerIn = (
	messages: ReadonlyArray<Pick<CrewMessageType, 'author' | 'receipt'>>
) =>
	activeAgent(
		messages.findLast(
			(message) => !message.receipt && isCrewKey(message.author)
		)?.author
	)

// The two fixed rules, checked before CLEF's model: a trailing "..." stacks,
// and an @mention of someone in `among` routes. Null when neither applies,
// and for an @everyone, whose agents the caller picks.
export function fixedRouting(
	text: string,
	among: ReadonlyArray<CrewKey> = crewKeys
): RoutingType | null {
	if (endsWithEllipsis(text)) return { kind: 'stack', agents: [], by: 'rule' }
	if (mentionsEveryone(text)) return null
	const mentioned = mentionedCrew(text).filter((key) => among.includes(key))
	return mentioned.length ? routeTo(mentioned, 'rule') : null
}

export const ActionSchema = z.object({ id: z.string(), label: z.string() })

// Which crew members have GitHub tools: "write" files through cards and
// edits directly, "read" only reads. Neither has any tools until the GitHub
// App's secrets are set.
export const githubAccess: Partial<Record<CrewKey, 'read' | 'write'>> = {
	'command-1': 'read',
	'product-1': 'write',
}

// Something an agent drafted for GitHub, which the admin can edit on its
// card before filing it. An epic is an issue with the "epic" label.
// The longest texts a GitHub draft or edit may hold, for the agents' tools
// and for the drafts the admin files.
export const GITHUB_LIMITS = {
	title: 200,
	body: 60_000,
	description: 20_000,
	label: 50,
	labels: 10,
} as const

const Title = z.string().trim().min(1).max(GITHUB_LIMITS.title)
const Body = z.string().trim().min(1).max(GITHUB_LIMITS.body)

export const GithubDraftSchema = z.discriminatedUnion('type', [
	z.object({
		type: z.literal('issue'),
		title: Title,
		body: Body,
		labels: z
			.array(z.string().trim().min(1).max(GITHUB_LIMITS.label))
			.max(GITHUB_LIMITS.labels),
		milestone: z.number().int().nullable(),
		// For the card; the number is what GitHub gets.
		milestoneTitle: z.string().nullable(),
	}),
	z.object({
		type: z.literal('milestone'),
		title: Title,
		description: z.string().trim().max(GITHUB_LIMITS.description),
		// YYYY-MM-DD, or null for none.
		dueOn: z.iso.date().nullable(),
	}),
	z.object({
		type: z.literal('comment'),
		issue: z.number().int(),
		body: Body,
	}),
])
export type GithubDraftType = z.infer<typeof GithubDraftSchema>

// A draft's title on its card; a comment has none of its own.
export const draftTitle = (draft: GithubDraftType) =>
	draft.type === 'comment' ? `Comment on #${draft.issue}` : draft.title

export const draftBody = (draft: GithubDraftType) =>
	draft.type === 'milestone' ? draft.description : draft.body
export type ActionType = z.infer<typeof ActionSchema>

// The author of the lines the room posts for GitHub's webhook: not a crew
// member and not an admin, so nothing it posts wakes anyone.
export const GITHUB_AUTHOR = 'github'

// One of a project's repositories: what the GitHub log, the GitHub tools
// and a draft's filing are about.
export const GithubRepoSchema = z.object({
	project: z.string(),
	repo: z.string(),
})
export type GithubRepoType = z.infer<typeof GithubRepoSchema>

// An issue or pull request in the room's copy of what is open on GitHub,
// and of what closed lately.
export const GithubItemSchema = GithubRepoSchema.extend({
	number: z.number().int(),
	kind: z.enum(['issue', 'pr']),
	title: z.string(),
	url: z.string(),
	labels: z.array(z.string()),
	milestone: z.string().nullable(),
	state: z.enum(['open', 'closed', 'merged']),
	updatedAt: z.string(),
	closedAt: z.string().nullable(),
})
export type GithubItemType = z.infer<typeof GithubItemSchema>

// One line in the project's room for an issue or a pull request that opened,
// closed, merged or reopened on GitHub. The title is anyone's text on a
// public repository: the app shows it as plain text only.
export const GithubEventSchema = GithubItemSchema.pick({
	kind: true,
	number: true,
	title: true,
	url: true,
}).extend({
	action: z.enum(['opened', 'closed', 'merged', 'reopened']),
	// A merged pull request's commit on main. Lines from before it was kept
	// have none.
	sha: z.string().optional(),
	// Lines from before a project kept several repositories have none: they
	// are the main repository's of the room's project.
	repo: z.string().optional(),
})
export type GithubEventType = z.infer<typeof GithubEventSchema>

// One Worker that Workers Builds built from a commit on main, from its
// GitHub check run. `builtAt` is when its first run finished: a re-run keeps
// it, so a re-run of an old commit does not pass for a newer build. `liveAt`
// is when the Worker first answered with this commit or a later one; a build
// that failed or was cancelled gets it from a later build.
export const GithubDeploySchema = GithubRepoSchema.extend({
	worker: z.string(),
	sha: z.string(),
	outcome: z.enum(['deployed', 'failed', 'cancelled']),
	builtAt: z.string(),
	liveAt: z.string().nullable(),
	url: z.string(),
})
export type GithubDeployType = z.infer<typeof GithubDeploySchema>

// A merged pull request's ticks: one when it merged, two once every Worker
// built from its commit deployed, and blue once each Worker runs it. A build
// that failed or was cancelled counts as live once a later build of that
// Worker is; until then, a cancelled one waits on that later build.
export type MergeTicksType = 'merged' | 'built' | 'live' | 'failed'

export function mergeTicksOf(deploys: Array<GithubDeployType>): MergeTicksType {
	const waiting = deploys.filter((deploy) => !deploy.liveAt)
	if (!deploys.length) return 'merged'
	if (waiting.some((deploy) => deploy.outcome === 'failed')) return 'failed'
	if (!waiting.length) return 'live'
	return waiting.every((deploy) => deploy.outcome === 'deployed')
		? 'built'
		: 'merged'
}

export const GithubLogSchema = z.object({
	// Open items, then the ones closed in the last GITHUB_CLOSED_DAYS, each
	// newest first.
	items: z.array(GithubItemSchema),
	// Builds of the last GITHUB_DEPLOY_DAYS, oldest first, and when that
	// window starts.
	deploys: z.array(GithubDeploySchema),
	deploysSince: z.string(),
	// Every repository a project lists, in the projects' order, and when the
	// room filled its copy of it from GitHub's API, once.
	repos: z.array(GithubRepoSchema.extend({ checkedAt: z.string().nullable() })),
})
export type GithubLogType = z.infer<typeof GithubLogSchema>

// Closed items stay in the room's copy this long.
export const GITHUB_CLOSED_DAYS = 14
// A merged pull request's line shows its builds for this long.
export const GITHUB_DEPLOY_DAYS = 90

// "#851" or "PR #852", or with a prefix: "PR sunlo#852".
export const githubRef = (
	item: Pick<GithubItemType, 'kind' | 'number'>,
	prefix = ''
) => `${item.kind === 'pr' ? 'PR ' : ''}${prefix}#${item.number}`

// How to name an issue in `at` from anywhere: "<project key>#854" for the
// project's main repository, "owner/name#854" for any other, and for a
// project keyed "p", since "p#41" is an item a pull request left.
export const githubPrefix = (
	projects: Array<Pick<ProjectType, 'key' | 'repos'>>,
	at: GithubRepoType
) => {
	const project = projects.find((project) => project.key === at.project)
	return project &&
		project.key !== 'p' &&
		sameRepo(mainRepo(project) ?? '', at.repo)
		? project.key
		: at.repo
}

// GitHub sends /issues/<n> on to /pull/<n> for a pull request, so this
// holds for a number the room's copy does not have.
export const githubIssueUrl = (repo: string, number: number) =>
	`https://github.com/${repo}/issues/${number}`

// "#851 opened: …" or "PR mhsnook/sunlo#852 merged: …".
export const githubEventLine = (event: GithubEventType) =>
	`${githubRef(event, event.repo)} ${event.action}: ${event.title}`

// An image the room keeps (the `image` table), as a message carries it.
export const MessageImageSchema = z.object({
	id: z.number().int(),
	width: z.number().int(),
	height: z.number().int(),
})
export type MessageImageType = z.infer<typeof MessageImageSchema>

// A redrawn version of a flow's step, from the card that offered it.
export const SketchVersionSchema = z.object({
	id: z.number(),
	label: z.string(),
	idea: z.string(),
	messageId: z.string(),
})
export type SketchVersionType = z.infer<typeof SketchVersionSchema>

// What the admin asked product-2 to do with one step of a flow: draw it
// again, or expand it into a sub-flow. A redo's `reply` is the card of new
// versions product-2 answered with; an expand's answer goes in `subflows`.
export const StepRequestSchema = z.object({
	note: z.string(),
	// How many new versions to draw, on a redo.
	count: z.number().int().optional(),
	by: z.string(),
	reply: z.string().optional(),
})
export type StepRequestType = z.infer<typeof StepRequestSchema>
export const DEFAULT_REDO_VERSIONS = 2
export const MAX_REDO_VERSIONS = 4

// One of product-2's mockups: HTML it wrote, which the room keeps with the
// picture the Worker took of it. `label` is its letter on an options card,
// or its step number on a flow card. The optional fields belong to a flow's
// steps.
export const SketchSchema = z.object({
	id: z.number(),
	label: z.string(),
	idea: z.string(),
	frame: z.enum(['phone', 'desktop']),
	// What the person does on this screen to reach the next one.
	action: z.string().optional(),
	// Shown to the admin only: nothing in the room waits on it.
	status: z.literal('approved').optional(),
	redo: StepRequestSchema.optional(),
	expand: StepRequestSchema.optional(),
	// The versions that replaced this step's picture, oldest first. The last
	// one is the step's current picture.
	versions: z.array(SketchVersionSchema).optional(),
	// The flow cards that expand this step.
	subflows: z.array(z.string()).optional(),
})
export type SketchType = z.infer<typeof SketchSchema>
export const SKETCHES_PER_HOUR = 24
export const MAX_OPTIONS = 4
export const MAX_FLOW_STEPS = 8

// Where a sketches card came from when it answers one step of a flow: a
// redo offers new versions of the step, and an expand is a sub-flow of it.
export const SketchOriginSchema = z.object({
	kind: z.enum(['redo', 'expand']),
	messageId: z.string(),
	step: z.number().int(),
	title: z.string(),
})
export type SketchOriginType = z.infer<typeof SketchOriginSchema>

// The admin's controls on a flow: one step, or (approve-all) every step.
export const StepActionSchema = z.discriminatedUnion('action', [
	z.object({ action: z.literal('approve') }),
	z.object({ action: z.literal('unapprove') }),
	z.object({ action: z.literal('approve-all') }),
	z.object({
		action: z.literal('redo'),
		note: z.string().trim().max(2000).default(''),
		count: z
			.number()
			.int()
			.min(1)
			.max(MAX_REDO_VERSIONS)
			.default(DEFAULT_REDO_VERSIONS),
	}),
	z.object({
		action: z.literal('expand'),
		note: z.string().trim().max(2000).default(''),
	}),
])
export type StepActionType = z.infer<typeof StepActionSchema>
export type StepActionInputType = z.input<typeof StepActionSchema>

// A flow's steps are numbered from 1; an options card's sketches are
// lettered (optionLabel in worker/crew/picks.ts).
export const stepLabel = (index: number) => String(index + 1)

export const isFlow = (card: CardType | null | undefined) =>
	card?.kind === 'sketches' && card.layout === 'flow'

// The step's picture now: its newest version, or the sketch it began as.
export const currentSketch = (step: SketchType) => step.versions?.at(-1) ?? step

// A card waiting on the admin's answer, as the room counts it
// (worker/crew/cards.ts): one with actions, or a flow with a step not yet
// approved.
export const waitsOnAdmin = (message: CrewMessageType) =>
	!!message.card &&
	!message.answer &&
	(message.card.actions.length > 0 ||
		(message.card.layout === 'flow' &&
			!!message.card.sketches?.some((step) => step.status == null)))

// ---- The painter ------------------------------------------------------------

// The image models product-2's painter can use, all through the Worker's AI
// binding. `references` is how many reference images a model takes; `svg`
// marks a model that answers with an SVG. Costs are Cloudflare's list prices.
export const PAINTER_MODELS = {
	'black-forest-labs/flux-3-image-klein': {
		label: 'FLUX.3 Klein',
		references: 10,
		svg: false,
		cost: 'about $0.009 an image',
	},
	'krea/krea-3': {
		label: 'Krea 3',
		references: 8,
		svg: false,
		cost: '$0.03 an image, plus $0.07 for each reference image',
	},
	'recraft/recraftv4-1-flash': {
		label: 'Recraft V4.1 Flash',
		references: 0,
		svg: false,
		cost: '$0.007 an image',
	},
	'recraft/recraftv4-1-vector': {
		label: 'Recraft V4.1 Vector (SVG)',
		references: 0,
		svg: true,
		cost: '$0.08 an image',
	},
} as const
export type PainterModel = keyof typeof PAINTER_MODELS
export const painterModelIds = Object.keys(PAINTER_MODELS) as [
	PainterModel,
	...Array<PainterModel>,
]
export const PainterModelSchema = z.enum(painterModelIds)

// The aspect ratios every painter model takes.
export const ASPECT_RATIOS = [
	'1:1',
	'4:5',
	'3:4',
	'2:3',
	'9:16',
	'5:4',
	'4:3',
	'3:2',
	'16:9',
] as const
export const PAINTINGS_PER_HOUR = 12
// A painting can be bigger than one row holds; the image store splits it
// into parts (worker/crew/image-store.ts).
export const MAX_PAINTING_BYTES = 8_000_000
export const MAX_STYLES_PER_PAINTING = 4
export const MAX_PAINTER_REFERENCES = 4
export const MAX_STYLE_EXAMPLES = 4

// A style the painter paints in: the admin manages these in the Product
// room's log. `prompt` is the text that sets the style, ahead of
// product-2's brief.
export const PainterStyleSchema = z.object({
	id: z.number(),
	name: z.string(),
	description: z.string(),
	prompt: z.string(),
	model: PainterModelSchema,
	examples: z.array(MessageImageSchema),
	at: z.string(),
})
export type PainterStyleType = z.infer<typeof PainterStyleSchema>

export const PainterStyleInputSchema = z.object({
	name: z.string().trim().min(1).max(60),
	description: z.string().trim().min(1).max(200),
	prompt: z.string().trim().min(1).max(2000),
	model: PainterModelSchema,
	// Image ids, in order.
	examples: z.array(z.number().int()).max(MAX_STYLE_EXAMPLES).default([]),
})
export type PainterStyleInputType = z.infer<typeof PainterStyleInputSchema>

// An SVG the room keeps (the `svg` table), with the PNG it was rendered to
// when that worked.
export const SvgRefSchema = z.object({
	id: z.number(),
	title: z.string(),
	width: z.number(),
	height: z.number(),
	png: z.number().nullable(),
})
export type SvgRefType = z.infer<typeof SvgRefSchema>
// The SVG table keeps one in a row, and a row holds at most 2 MB.
export const MAX_SVG_BYTES = 1_800_000
export const SVGS_PER_HOUR = 24

// One painting on a paintings card: an image, an SVG from a vector model,
// or the error its model gave. `label` is its letter on the card.
export const PaintingSchema = z.object({
	id: z.number(),
	label: z.string(),
	style: z.string(),
	model: PainterModelSchema,
	image: MessageImageSchema.nullable(),
	svg: SvgRefSchema.nullable(),
	error: z.string().nullable(),
})
export type PaintingType = z.infer<typeof PaintingSchema>

// A username a "github" card's draft holds only as an ordinary word, which
// the check let through (findPersonalData in worker/crew/github.ts).
export const UsernameWordSchema = z.object({
	word: z.string(),
	// The keys of the projects whose database has the username.
	projects: z.array(z.string()),
})
export type UsernameWordType = z.infer<typeof UsernameWordSchema>

// '"month" is also a username in sunlo', for the card and the run's receipt.
export const usernameWordsNote = (words: Array<UsernameWordType>) =>
	words
		.map(
			({ word, projects }) =>
				`"${word}" is also a username${projects.length ? ` in ${joinAnd(projects)}` : ''}`
		)
		.join('; ')

const joinAnd = (items: Array<string>) =>
	items.length > 1
		? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
		: items.join('')

export const ChecklistItemSchema = z.object({
	text: z.string(),
	done: z.boolean(),
})

export const LearningSchema = z.object({
	text: z.string(),
	// The agent, or "admin:<uid>", that wrote it.
	by: z.string(),
	// Where it goes at close, if kept: an agent's memory, or a project's
	// rules.
	target: z.union([
		z.object({ agent: z.enum(crewKeys) }),
		z.object({ project: z.string() }),
	]),
	keep: z.boolean(),
})

// An open item's title holds 120 characters, so a leftover fits either
// place it can go.
export const LEFTOVER_MAX = 120

// Where a leftover goes when the admin closes its thread from the wrap-up
// card: a member's to-do or open item, or nowhere.
export const LeftoverToSchema = z.union([
	z.object({ agent: z.enum(crewKeys), as: z.enum(['todo', 'open-item']) }),
	z.object({ dropped: z.literal(true) }),
])
export type LeftoverToType = z.infer<typeof LeftoverToSchema>

// A member's proposal to close its thread (docs/threads.md), whose outcome
// is the card's body: the brief's finished-when list and learnings as they
// stood, each learning ticked as the brief kept it.
export const WrapUpSchema = z.object({
	finishedWhen: z.array(ChecklistItemSchema),
	learnings: z.array(LearningSchema),
	leftovers: z.array(z.object({ text: z.string(), to: LeftoverToSchema })),
	// What the thread's pull request left that closing from the card settled.
	// Until then the card shows the thread's own, as they are now.
	pullRequest: z
		.array(SettleInputSchema.extend({ text: z.string() }))
		.optional(),
})
export type WrapUpType = z.infer<typeof WrapUpSchema>

// The admin's ticks on the card when they close the thread from it: one
// per learning, where each leftover goes, and an outcome for each item the
// thread's pull request left.
export const WrapUpChoicesSchema = z.object({
	keep: z.array(z.boolean()),
	leftovers: z.array(LeftoverToSchema),
	pullRequest: z.array(SettleInputSchema).optional(),
})
export type WrapUpChoicesType = z.infer<typeof WrapUpChoicesSchema>

// The card's ticks as the member proposed them.
export const wrapUpChoices = (wrapUp: WrapUpType): WrapUpChoicesType => ({
	keep: wrapUp.learnings.map((learning) => learning.keep),
	leftovers: wrapUp.leftovers.map((leftover) => leftover.to),
})

// Something an agent brings the admin, with the buttons they answer with.
// - question: a question in a shared room; change: a proposed change to
//   the agent's plan
// - In any subject's room: decide (on hold until the admin answers), know
//   (nothing to answer) and escalate (needs more than the crew has), and
//   charter (a proposed entry for the room's charter, `ref`), standard (a
//   proposed fleet standard, `ref`), and handbook (a suggested change to a
//   handbook document, `ref`). No tool brings a confirm card (acted in the
//   admin's stead) any more; older ones still load.
// - brief (the weekly brief, in the Ready Room; older ones also left a part
//   in each project's room, and older still are in command-1's room) and
//   report (command-2's pre-meeting report, in each project's room; older
//   ones in command-1's room)
// - github: a draft for GitHub (`draft`), which "File it" publishes
// - sketches: product-2's mockups (`sketches`). As options, one action for
//   each, which picks it. As a flow, the screens in order, and one action
//   that approves the whole flow
// - paintings: the painter's paintings (`paintings`), one action for each
//   that worked
// - svgs: SVGs product-2 drew (`svgs`), with nothing to answer
export const CardSchema = z.object({
	kind: z.enum([
		'question',
		'change',
		'decide',
		'confirm',
		'know',
		'escalate',
		'charter',
		'standard',
		'handbook',
		'brief',
		'report',
		'github',
		'sketches',
		'paintings',
		'svgs',
		'verification',
		// A member's proposal to close its thread (`wrapUp`).
		'wrap-up',
	]),
	title: z.string().nullable(),
	// Empty for a card with nothing to answer.
	actions: z.array(ActionSchema),
	// The charter entry a "charter" card proposes, the standard a
	// "standard" card proposes (shared/standards.ts), or the suggestion a
	// "handbook" card makes (shared/handbook.ts).
	ref: z.number().nullable(),
	draft: GithubDraftSchema.optional(),
	// Where a "github" card files. Cards from before projects kept several
	// repositories have none, and file to the oldest project's main one.
	repo: GithubRepoSchema.optional(),
	usernameWords: z.array(UsernameWordSchema).optional(),
	// The items a closed pull request left that a "github" draft holds, by id:
	// filing it settles them.
	covers: z.array(z.number().int()).optional(),
	sketches: z.array(SketchSchema).optional(),
	// A sketches card without it shows options. Only a flow stores it now;
	// cards from before keep 'options'.
	layout: z.enum(['options', 'flow']).optional(),
	from: SketchOriginSchema.optional(),
	paintings: z.array(PaintingSchema).optional(),
	svgs: z.array(SvgRefSchema).optional(),
	// The check a "verification" card reports (shared/verify.ts).
	verification: z.number().optional(),
	wrapUp: WrapUpSchema.optional(),
})
export type CardType = z.infer<typeof CardSchema>

// The biggest image the admin can upload. The app shrinks a pasted image
// under it.
export const MAX_UPLOAD_BYTES = 1_800_000
// The app scales a pasted image down to this many pixels on its long side.
export const MAX_IMAGE_SIDE = 2000
export const MAX_IMAGES_PER_MESSAGE = 6
// The types the room stores, and serves back with the same content type.
export const IMAGE_TYPES = [
	'image/png',
	'image/jpeg',
	'image/webp',
	'image/gif',
] as const
export type ImageMimeType = (typeof IMAGE_TYPES)[number]

// What an agent reads for a message's images: a line each.
export const imageLine = (image: MessageImageType) =>
	`[image ${image.id} attached, ${image.width}×${image.height}]`

export const withImageLines = (
	body: string,
	images: ReadonlyArray<MessageImageType>
) => [body, ...images.map(imageLine)].filter(Boolean).join('\n')

// The admin's pick among answers agents gave side by side, kept on the
// admin's message (`CrewMessageType.pick`, the message table's pick column).
// Set and cleared with PUT and DELETE /api/crew/messages/:id/pick.
export const AnswerPickSchema = z.object({
	// The id of the agent's message the admin liked.
	answer: z.string(),
	by: z.string(),
	at: z.string(),
	why: z.string().nullable(),
})
export type AnswerPickType = z.infer<typeof AnswerPickSchema>

export const CrewMessageSchema = z.object({
	id: z.string(),
	at: z.string(),
	// A crew key for an agent, "admin:<uid>", or GITHUB_AUTHOR.
	author: z.string(),
	authorName: z.string(),
	// Empty when the message is only images.
	body: z.string(),
	images: z.array(MessageImageSchema),
	// Set on admin messages only.
	routing: RoutingSchema.nullable(),
	card: CardSchema.nullable(),
	answer: z
		.object({
			actionId: z.string(),
			label: z.string(),
			by: z.string(),
			at: z.string(),
			// What a filed "github" card became.
			url: z.string().optional(),
			// The admin's own message they wrote with the answer.
			noteId: z.string().optional(),
		})
		.nullable(),
	place: MessagePlaceSchema,
	// Where the admin said, after sending, this message should have gone.
	corrected: RoutingSchema.nullable(),
	// The room's list of the edits an agent's run made, not the agent speaking.
	receipt: z.boolean(),
	// A message in a thread: the id of the thread's first message.
	parent: z.string().nullable(),
	// Set on the room's line for a GitHub event, whose author is GITHUB_AUTHOR.
	github: GithubEventSchema.nullable(),
	// On an agent's message in a shared room: the admin's message that woke
	// the run that posted it.
	wokenBy: z.string().nullable(),
	// On the admin's message: the answer they liked, of those two or more
	// agents posted to it side by side.
	pick: AnswerPickSchema.nullable(),
})
export type CrewMessageType = z.infer<typeof CrewMessageSchema>

// The agent who speaks a message: null for the admin's own messages and for
// the room's receipts.
export const speakerOf = (message: CrewMessageType): CrewKey | null =>
	isCrewKey(message.author) && !message.receipt ? message.author : null

// A receipt or a GitHub line starts no thread, by the admin or by an agent.
// A closed pull request's ritual opens the one under its line itself.
export const startsNoThread = (
	message: Pick<CrewMessageType, 'author' | 'receipt'>
) => message.receipt || message.author === GITHUB_AUTHOR

export const AgentStatusSchema = z.object({
	state: z.enum(['idle', 'working']),
	since: z.string(),
	// The Flue conversations running now: `memory` for the agent's own room,
	// `shared:<place>` for a shared room, `thread:<id>` for a thread.
	// Missing on statuses saved before rooms had conversations of their own.
	in: z.array(z.string()).optional(),
	// The conversations it has been sent a message or a signal in that no
	// run has read yet.
	queued: z.array(z.string()).optional(),
})
export type AgentStatusType = z.infer<typeof AgentStatusSchema>

// The weekly cycle: command-1 writes a brief early on Sunday, and the meeting
// with the admin is due until it happens.
export const WeeklySchema = z.object({
	briefAt: z.string().nullable(),
	meetingAt: z.string().nullable(),
	// The IANA time zone the brief's "Sunday 04:00" is in.
	timezone: z.string(),
})
export type WeeklyType = z.infer<typeof WeeklySchema>

export const meetingDue = (weekly: WeeklyType) =>
	!!weekly.briefAt && (!weekly.meetingAt || weekly.meetingAt < weekly.briefAt)

// The crew room's synced state: what every connected browser holds live.
export const RoomStateSchema = z.object({
	statuses: z.record(z.string(), AgentStatusSchema),
	weekly: WeeklySchema,
	// Cards waiting on the admin in each room, by its place (`room:<key>`,
	// `ready`, `project:<key>`), for the sidebar. An agent's room counts its
	// threads' too.
	openCards: z.record(z.string(), z.number()),
})
export type RoomStateType = z.infer<typeof RoomStateSchema>

export const RoomSnapshotSchema = RoomStateSchema.extend({
	messages: z.array(CrewMessageSchema),
	// When this admin last opened the room, before this visit. The app draws
	// the "New since" line here.
	seenAt: z.string().nullable(),
})
export type RoomSnapshotType = z.infer<typeof RoomSnapshotSchema>

export const TodoSchema = z.object({
	id: z.number(),
	text: z.string(),
	note: z.string().nullable(),
	done: z.boolean(),
	at: z.string(),
	doneAt: z.string().nullable(),
	// The thread's root, for a to-do the agent added in a thread.
	thread: z.string().nullable(),
})
export type TodoType = z.infer<typeof TodoSchema>

export const MemorySchema = z.object({
	id: z.number(),
	// "metric" and "chart" are command-2's playbook: the metrics the admin likes in
	// each domain, and how they like charts drawn.
	// "style" is how the admin likes GitHub issues written, learned from the
	// drafts they edit before filing.
	kind: z.enum(['fact', 'metric', 'chart', 'style']),
	domain: z.string().nullable(),
	text: z.string(),
	at: z.string(),
})
export type MemoryType = z.infer<typeof MemorySchema>

// What the whole crew knows about the admin, such as their name and how to
// refer to them. Only the admin writes it; every agent reads it every run.
export const CommonKnowledgeSchema = z.object({
	id: z.number(),
	text: z.string(),
	at: z.string(),
})
export type CommonKnowledgeType = z.infer<typeof CommonKnowledgeSchema>

// The longest text the voice model reads in one request.
export const MAX_SPEECH_CHARS = 2000

// The Situation Report is the coach's document on where each project and
// each agent's work stand now. command-1 and the admin write it, and every agent reads the
// whole of it at the top of every run, so it has a cap of its own.
export const SITREP = 'Situation Report'
export const SITREP_MAX = 4000
// The coach's documents from the weekly meeting: the plan every run
// reads, under a cap of its own, and the week-by-week log.
export const WEEKLY_PLAN = 'Weekly plan'
export const WEEKLY_PLAN_MAX = 2000
export const ATTENTION_LOG = 'Attention log'
export const DOCUMENT_MAX = 40_000
export const documentMax = (name: string, room: string) =>
	name === SITREP
		? SITREP_MAX
		: name === WEEKLY_PLAN && room === COACH
			? WEEKLY_PLAN_MAX
			: DOCUMENT_MAX

// A link to a document is `[the Roadmap](doc:3)`. It names the id, not the
// name, because two names can slug alike and an id never changes.
export const documentHref = (id: number) => `doc:${id}`

// Where a document belongs: an agent's room, or the Ready Room, whose
// documents are the crew's handbook (shared/handbook.ts).
export const DocumentRoomSchema = z.union([
	z.enum(roomKeys),
	z.literal(READY_ROOM),
])
export type DocumentRoomType = z.infer<typeof DocumentRoomSchema>

export const documentRoomName = (room: DocumentRoomType) =>
	room === READY_ROOM ? 'Handbook' : roomNames[room]

// A room's documents, as its room log lists them. Revision 0 is a document
// nobody has written yet.
export const DocumentSummarySchema = z.object({
	id: z.number(),
	room: DocumentRoomSchema,
	name: z.string(),
	revision: z.number(),
	// Null at revision 0.
	byName: z.string().nullable(),
	at: z.string().nullable(),
})
export type DocumentSummaryType = z.infer<typeof DocumentSummarySchema>

export const RevisionSchema = z.object({
	revision: z.number(),
	// One line on what changed. Empty when the admin left it out.
	summary: z.string(),
	// A crew key, or "admin:<uid>".
	by: z.string(),
	byName: z.string(),
	at: z.string(),
})
export type RevisionType = z.infer<typeof RevisionSchema>

export const RevisionTextSchema = RevisionSchema.extend({ text: z.string() })
export type RevisionTextType = z.infer<typeof RevisionTextSchema>

// A document's current text, and its revisions, newest first.
export const DocumentSchema = DocumentSummarySchema.extend({
	text: z.string(),
	revisions: z.array(RevisionSchema),
})
export type DocumentType = z.infer<typeof DocumentSchema>

export const OpenItemSchema = z.object({
	id: z.number(),
	title: z.string(),
	tag: z.string().nullable(),
	at: z.string(),
})
export type OpenItemType = z.infer<typeof OpenItemSchema>

// What a room knows about the admin: principles (philosophy, strategy,
// taste) and lessons (how they decide). Each agent's room keeps its own. An
// entry counts only once the admin keeps it; until then it is a card in the
// room. A project's room keeps rules instead: what holds for that project
// alone, which only the admin writes.
export const CharterEntrySchema = z.object({
	id: z.number(),
	kind: z.enum(['principle', 'lesson', 'rule']),
	text: z.string(),
	why: z.string().nullable(),
	status: z.enum(['proposed', 'kept', 'dropped']),
	at: z.string(),
	keptAt: z.string().nullable(),
})
export type CharterEntryType = z.infer<typeof CharterEntrySchema>

// Whose charter: an agent's room, by the agent's key, or a project's room,
// by its place, which no agent's key can be.
export type CharterKeyType = RoomKey | ProjectPlaceType

// The most of one project's rules that every briefing carries, a line
// each. The admin sees in the project's details when its rules run past it.
export const PROJECT_RULES_MAX = 1500

// A rule's line in a briefing. A line break in a rule would end the list
// item, and its next line could read as a heading of the briefing's own.
export const ruleLine = (rule: string) => `- ${rule.replace(/\s+/g, ' ')}`

// How many of a project's rules, in order, fit in a briefing.
export function rulesThatFit(rules: ReadonlyArray<string>) {
	let length = 0
	let count = 0
	for (const rule of rules) {
		length += ruleLine(rule).length + (count ? 1 : 0)
		if (length > PROJECT_RULES_MAX) break
		count += 1
	}
	return count
}

// What a thread is for, and how it went.
export const ThreadBriefSchema = z.object({
	context: z.string().nullable(),
	goal: z.string().nullable(),
	finishedWhen: z.array(ChecklistItemSchema),
	// What the admin owes in the thread. An agent's are rows of `todo`.
	adminTodos: z.array(ChecklistItemSchema),
	learnings: z.array(LearningSchema),
	// The wrap-up card's, when the admin closes the thread from it. Any
	// other close clears it.
	outcome: z.string().nullable(),
})
export type ThreadBriefType = z.infer<typeof ThreadBriefSchema>
export type ChecklistItemType = z.infer<typeof ChecklistItemSchema>
export type LearningType = z.infer<typeof LearningSchema>

export const learningTargetName = (target: LearningType['target']) =>
	'agent' in target
		? `${displayName(target.agent)}'s memory`
		: `the rules of ${target.project}`

export const THREAD_TITLE_MAX = 120
export const BRIEF_TEXT_MAX = 2000
export const BRIEF_LINE_MAX = 300
export const BRIEF_ITEMS_MAX = 20

const BriefLine = z.string().trim().min(1).max(BRIEF_LINE_MAX)
const BriefList = <T extends z.ZodType>(item: T) =>
	z.array(item).max(BRIEF_ITEMS_MAX)

// A change to a thread's brief, from the gear or edit_thread_brief: each
// field given replaces the brief's, and an empty title, context or goal
// clears it. The outcome is the wrap-up card's, so neither edits it.
export const BriefEditSchema = z
	.object({
		title: z.string().max(THREAD_TITLE_MAX),
		context: z.string().trim().max(BRIEF_TEXT_MAX),
		goal: z.string().trim().max(BRIEF_LINE_MAX),
		finishedWhen: BriefList(ChecklistItemSchema.extend({ text: BriefLine })),
		adminTodos: BriefList(ChecklistItemSchema.extend({ text: BriefLine })),
		// `by` is the editor's for a new learning. `keep` is the admin's to
		// set, and starts ticked.
		learnings: BriefList(
			LearningSchema.pick({ target: true })
				.extend({ text: BriefLine })
				.extend({ keep: z.boolean().optional() })
		),
	})
	.partial()
export type BriefEditType = z.infer<typeof BriefEditSchema>

// An item the thread's pull request left. `to` is null until the admin
// settles it, or closes the thread; `proposal` settles nothing.
export const PullRequestItemSchema = z.object({
	id: z.number().int(),
	text: z.string(),
	heading: z.string().nullable(),
	// The description or the comment the box was in.
	source: z.string(),
	to: ItemOutcomeSchema.nullable(),
	// Set once it is parked, and changed on the list from then on.
	listed: ListedSchema.nullable(),
	proposal: z
		.object({
			to: ItemOutcomeSchema,
			why: z.string(),
			by: z.enum(crewKeys),
		})
		.nullable(),
})
export type PullRequestItemType = z.infer<typeof PullRequestItemSchema>

// A thread: a conversation of its own with the agent that owns it. The
// admin's thread with an agent starts from the compose bar, from a message
// in the room, or from a message in a project's room. Its first message is
// in the timeline of `place`; its replies are in `thread:<root>`.
export const ThreadSchema = z.object({
	root: CrewMessageSchema,
	// The room it lives in.
	place: PlaceSchema,
	// The one agent it is with: in an agent's own room, and at the meeting.
	// Null for a shared room's thread, which is with
	// whoever the admin's messages in it wake.
	agent: z.enum(crewKeys).nullable(),
	// Every agent in it, in the order they joined: `agent`, or each agent
	// woken in a shared room's thread.
	members: z.array(z.enum(crewKeys)),
	kind: z.enum(['compose', 'message', 'project', 'meeting']),
	// The project it is about, a project's key.
	project: z.string().nullable(),
	// The message in a project's room it was started from.
	source: z
		.object({ id: z.string(), place: SharedPlaceSchema, excerpt: z.string() })
		.nullable(),
	// "admin:<uid>", or the agent that took it from a project's room.
	startedBy: z.string(),
	at: z.string(),
	closedAt: z.string().nullable(),
	// When this admin last read it, before this visit.
	seenAt: z.string().nullable(),
	// Null until someone names it: threadTitle falls back to the first
	// message.
	title: z.string().nullable(),
	brief: ThreadBriefSchema,
	pullRequest: z.array(PullRequestItemSchema),
})
export type ThreadType = z.infer<typeof ThreadSchema>

export const undecided = (thread: Pick<ThreadType, 'pullRequest'>) =>
	thread.pullRequest.filter((item) => !item.to)

// What a thread or a favour is called.
export const threadTitle = (
	root: Pick<CrewMessageType, 'body'>,
	title: string | null = null
) => title ?? (openingLines(root.body, 80) || 'Images')

// The stage chip: `stage` in spec/threads/lifecycle.spock.
export const threadStages = [
	'opened',
	'under-way',
	'ready-to-wrap',
	'closed',
] as const
export type ThreadStageType = (typeof threadStages)[number]

export function stageOf(input: {
	closedAt: string | null
	goal: string | null
	wrapUpWaits: boolean
}): ThreadStageType {
	if (input.closedAt) return 'closed'
	if (input.wrapUpWaits) return 'ready-to-wrap'
	return input.goal ? 'under-way' : 'opened'
}

export const stageNames: Record<ThreadStageType, string> = {
	opened: 'Opened',
	'under-way': 'Under way',
	'ready-to-wrap': 'Ready to wrap',
	closed: 'Closed',
}

export const isWaitingWrapUp = (message: CrewMessageType) =>
	message.card?.kind === 'wrap-up' && !message.answer

// How a wrap-up card is answered: by the admin with one of its two actions,
// or by the room, when a later proposal replaces it, the admin writes in
// the thread, an agent edits the brief, or the admin closes the thread from
// elsewhere.
export const wrapUpAnswers = {
	close: 'Close thread',
	'keep-working': 'Keep working',
	replaced: 'Replaced by a later wrap-up',
	withdrawn: 'Withdrawn: the thread went on',
	'brief-changed': 'Withdrawn: the brief changed',
	closed: 'Closed without this wrap-up',
} as const
export type WrapUpAnswerType = keyof typeof wrapUpAnswers

// The wrap-up card's `data-state`.
export const wrapUpStates = [
	'waiting',
	'kept-working',
	'closed',
	'withdrawn',
] as const
export type WrapUpStateType = (typeof wrapUpStates)[number]

export function wrapUpState(
	answer: CrewMessageType['answer']
): WrapUpStateType {
	switch (answer?.actionId as WrapUpAnswerType | undefined) {
		case undefined:
			return 'waiting'
		case 'keep-working':
			return 'kept-working'
		case 'close':
		case 'closed':
			return 'closed'
		default:
			return 'withdrawn'
	}
}

export const threadStage = (
	thread: Pick<ThreadType, 'closedAt' | 'brief'>,
	replies: ReadonlyArray<CrewMessageType>
) =>
	stageOf({
		closedAt: thread.closedAt,
		goal: thread.brief.goal,
		wrapUpWaits: replies.some(isWaitingWrapUp),
	})

// An agent's run in one of its conversations, from its status.
export function runIn(
	status: AgentStatusType | undefined,
	conversation: string
): 'idle' | 'queued' | 'running' {
	if (status?.state === 'working' && status.in?.includes(conversation)) {
		return 'running'
	}
	return status?.queued?.includes(conversation) ? 'queued' : 'idle'
}

// Who wrote the thread's latest message. Receipts are the room's, and a
// card is not a word to answer: an answered card leaves the turn where it
// was.
export function lastWord(
	root: CrewMessageType,
	replies: ReadonlyArray<CrewMessageType>
): 'admin' | 'agent' {
	const last = [root, ...replies].findLast(
		(message) => !message.receipt && !message.card
	)
	return last && isCrewKey(last.author) ? 'agent' : 'admin'
}

// The waiting chip: `waiting_on` in spec/threads/lifecycle.spock.
export const waitingStates = ['you', 'working', 'no-answer', 'none'] as const
export type WaitingStateType = (typeof waitingStates)[number]

export type WaitingOnType = {
	state: WaitingStateType
	// The agents whose run in the thread is queued or running.
	working: Array<CrewKey>
}

// A run queued or going says so before a card that waits does (#99).
export function waitingOn(
	thread: Pick<ThreadType, 'root' | 'closedAt' | 'pullRequest'>,
	replies: ReadonlyArray<CrewMessageType>,
	statuses: Readonly<Record<string, AgentStatusType>>
): WaitingOnType {
	const cardWaits = replies.some(waitsOnAdmin)
	if (thread.closedAt) {
		return { state: cardWaits ? 'you' : 'none', working: [] }
	}
	const conversation = threadPlace(thread.root.id)
	const working = crewKeys.filter(
		(key) => runIn(statuses[key], conversation) !== 'idle'
	)
	if (working.length) return { state: 'working', working }
	if (
		cardWaits ||
		undecided(thread).length ||
		lastWord(thread.root, replies) === 'agent'
	) {
		return { state: 'you', working }
	}
	return { state: 'no-answer', working }
}

// How a favour ended: closed by one of its two agents, at the reply limit,
// by the helper's run ending with no reply (lapsed), by the asker's ending
// with nothing to add (answered), by the asker's run failing before it heard
// the reply (undelivered), with the thread it was asked in, by the admin, or
// when favours moved out of threads.
export const favourEnds = [
	'asker',
	'helper',
	'limit',
	'lapsed',
	'answered',
	'undelivered',
	'thread',
	'admin',
	'migrated',
] as const
export type FavourEndType = (typeof favourEnds)[number]

// A favour one agent asked of another with pass_note (docs/favours.md). Its
// note is a message in `place`, or a reply in the thread it was asked in;
// its replies are in `thread:<root>`.
export const FavourSchema = z.object({
	root: CrewMessageSchema,
	place: PlaceSchema,
	asker: z.enum(crewKeys),
	helper: z.enum(crewKeys),
	state: z.enum(['open', 'closed', 'refused']),
	// Whose run it waits on.
	turn: z.enum(['helper', 'asker']).nullable(),
	closedBy: z.enum(favourEnds).nullable(),
	closedAt: z.string().nullable(),
	// When this admin last read it, before this visit.
	seenAt: z.string().nullable(),
})
export type FavourType = z.infer<typeof FavourSchema>

// What the favour's chip shows: `view` in spec/favours/proposed.spock.
export const chipStates = [
	'refused',
	'working',
	'replied',
	'done',
	'lapsed',
	'undelivered',
	'closed',
] as const
export type ChipStateType = (typeof chipStates)[number]

export function chipState(
	favour: Pick<FavourType, 'state' | 'turn' | 'closedBy'>
): ChipStateType {
	if (favour.state === 'refused') return 'refused'
	if (favour.state === 'open') {
		return favour.turn === 'asker' ? 'replied' : 'working'
	}
	switch (favour.closedBy) {
		case 'lapsed':
			return 'lapsed'
		case 'undelivered':
			return 'undelivered'
		case 'thread':
		case 'admin':
		case 'migrated':
			return 'closed'
		default:
			return 'done'
	}
}

// The admin's messages in a thread with no one agent go where CLEF sends
// them, as in the room, and whoever they wake joins.
export const routesThroughClef = (thread: Pick<ThreadType, 'agent'>) =>
	thread.agent === null

// Every thread the app shows, in every room: the open ones, those closed in
// the last two weeks, and any closed one that still holds a waiting card,
// newest first, with each one's replies.
export const ThreadsSchema = z.object({
	threads: z.array(ThreadSchema),
	favours: z.array(FavourSchema),
	// Each thread's and each favour's replies, by its first message.
	replies: z.record(z.string(), z.array(CrewMessageSchema)),
})
export type ThreadsType = z.infer<typeof ThreadsSchema>

// The admin starts a thread with one of these, beside an optional message.
export const ThreadStartSchema = z.union([
	z.object({ from: z.literal('compose') }),
	// A message in the room, which becomes the thread's first.
	z.object({ from: z.literal('message'), messageId: z.string() }),
])
export type ThreadStartType = z.infer<typeof ThreadStartSchema>

// A link to a thread, in any room, as `[text](thread:<id>)`. Text written
// before threads lived outside agents' rooms links as `thread:<room>/<id>`.
export const threadHref = (root: string) => `thread:${root}`

// A link to one message, in any room or thread, as `[text](msg:<id>)`.
export const messageHref = (id: string) => `msg:${id}`

// One subject's room: its latest messages, and when this admin last opened
// it. Its threads are in the threads list (ThreadsSchema).
export const AgentRoomSchema = z.object({
	messages: z.array(CrewMessageSchema),
	seenAt: z.string().nullable(),
})
export type AgentRoomType = z.infer<typeof AgentRoomSchema>

// The weekly meeting, which happens in the Ready Room.
export const CommandSchema = z.object({
	// Set while this week's meeting is under way.
	meetingStartedAt: z.string().nullable(),
	// The meeting's thread, while it is under way.
	meetingThread: z.string().nullable(),
	// How many milestones, and how many epics, may be open at once.
	cap: z.number().int().nullable(),
	waitingBriefs: z.array(WaitingBriefSchema),
})
export type CommandType = z.infer<typeof CommandSchema>

// A change the admin made to an agent's workspace, which the
// agent hears about on its next run.
export const AdminChangeSchema = z.object({
	what: z.string(),
	at: z.string(),
})
export type AdminChangeType = z.infer<typeof AdminChangeSchema>

export const WorkspaceSchema = z.object({
	agent: z.enum(crewKeys),
	todos: z.array(TodoSchema),
	memory: z.array(MemorySchema),
	openItems: z.array(OpenItemSchema),
	// This agent's cards from the shared rooms and its own room, newest first.
	cards: z.array(CrewMessageSchema),
	statusLine: StatusLineSchema.nullable().optional(),
})
export type WorkspaceType = z.infer<typeof WorkspaceSchema>

// One step of an agent's run: a tool it called, or a block of the model's
// thinking.
export const RunStepSchema = z.object({
	// The tool call's id, or "<turn>:<block>" for thinking.
	id: z.string(),
	kind: z.enum(['tool', 'thinking']),
	state: z.enum(['running', 'done', 'failed']),
	// The step in words for each state: "Running a query", "Ran a query",
	// "Failed to run a query".
	title: z.object({
		running: z.string(),
		done: z.string(),
		failed: z.string(),
	}),
	// The tool's key input, such as the SQL it ran, or the thinking text.
	// Truncated.
	detail: z.string().nullable(),
	// Why the tool failed. Truncated.
	error: z.string().nullable(),
	at: z.string(),
	ms: z.number().nullable(),
})
export type RunStepType = z.infer<typeof RunStepSchema>

// One run of an agent, in one of its conversations. The room keeps the last
// few of each agent's runs.
export const RunSchema = z.object({
	id: z.number(),
	agent: z.enum(crewKeys),
	// The thread's first message, for a run in a thread (a favour included).
	thread: z.string().nullable(),
	// The Flue conversation the run is in (AgentStatusSchema's `in`).
	conversation: z.string().nullable(),
	// Where the run posts: its room's timeline, or its thread's.
	place: MessagePlaceSchema,
	startedAt: z.string(),
	endedAt: z.string().nullable(),
	outcome: z.enum(['working', 'done', 'failed']),
	// What the run produced: the agent's last message, else its receipt,
	// else the message that woke it. Null while it runs.
	messageId: z.string().nullable(),
	steps: z.array(RunStepSchema),
	// Steps left out to keep the list short: the run took this many more.
	dropped: z.number(),
	// Why a failed run stopped, as Flue reported it.
	error: z.string().nullable(),
})
export type RunType = z.infer<typeof RunSchema>

// What the room pushes over its WebSocket.
export type RoomEvent =
	// A new or changed message, in a room or in a thread (its place).
	| { type: 'message'; message: CrewMessageType }
	| { type: 'workspace'; agent: CrewKey }
	// The weekly meeting changed.
	| { type: 'command' }
	| { type: 'charter'; room: CharterKeyType }
	// A project's focus changed.
	| { type: 'focus' }
	// A fleet standard, or a repository's adoption of one, changed.
	| { type: 'standards' }
	// A project's database reader changed (shared/project-data.ts).
	| { type: 'project-data' }
	| { type: 'common-knowledge' }
	| { type: 'document'; id: number }
	// A handbook document's description, order, readers or suggestions
	// changed, or its text (shared/handbook.ts).
	| { type: 'handbook' }
	| { type: 'painter-styles' }
	// The room's copy of what is open on GitHub changed.
	| { type: 'github' }
	// A check of a merged pull request changed (shared/verify.ts).
	| { type: 'verification' }
	// A ritual, or the list of parked items, changed (shared/rituals.ts).
	| { type: 'rituals' }
	| { type: 'parked' }
	// A run started, took a step, or ended.
	| { type: 'run'; run: RunType }
	// The agent's streamed reply to the admin's message `messageId` so far,
	// whole each time, or null once the reply is saved or came to nothing.
	// `place` is where the reply will be saved: the room's own timeline, or
	// a thread's (`thread:<root>`).
	| {
			type: 'delta'
			agent: CrewKey
			messageId: string
			place: MessagePlaceType
			text: string | null
	  }
	// A thread of either kind started or closed. Its `seenAt` is null: the
	// reader's own is in the app.
	| { type: 'thread'; thread: ThreadType }
	| { type: 'favour'; favour: FavourType }
	// Messages left the timeline of `from` for a thread started from the
	// message they answer; each carries its new place.
	| { type: 'moved'; from: PlaceType; messages: Array<CrewMessageType> }
