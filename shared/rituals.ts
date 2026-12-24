import { z } from 'zod'
import { COACH, COACH_RITUAL } from './weekly-plan'
import { crewKeys, type CrewKey, GithubRepoSchema } from './crew'
import {
	IssueRefSchema,
	ItemOutcomeSchema,
	ItemStateSchema,
	ItemTextSchema,
	OutcomeChoiceSchema,
} from './item-outcomes'

// What starts a ritual. A closed set, stored as text in `ritual.trigger`, so
// a new trigger (a schedule, a Dependabot alert) is a new entry here and a
// case where the room fires it, with no migration.
export const ritualTriggers = ['pull_request.closed', 'meeting'] as const
export const RitualTriggerSchema = z.enum(ritualTriggers)
export type RitualTriggerType = z.infer<typeof RitualTriggerSchema>

export const ritualTriggerLabels: Record<RitualTriggerType, string> = {
	'pull_request.closed': 'When a pull request closes, merged or not',
	meeting: 'When the admin starts the weekly meeting',
}

export const RITUAL_PROMPT_MAX = 6000

type DefaultRitual = {
	key: string
	name: string
	trigger: RitualTriggerType
	agent: CrewKey
	prompt: string
	enabled: boolean
}

export const PARK_AND_MOVE_ON = 'park-and-move-on'

const parkAndMoveOn = `A pull request just closed, and this message lists the boxes it left unchecked, in its description and in its comments. Help the admin give each one an outcome, so nothing is lost and little is left over.

1. Read them together. Group the ones that are the same piece of work.
2. Propose "fixed-elsewhere" when the work is already done: in this pull request, in a later one, or in an issue you can see on GitHub. Name where, when you know.
3. For work worth doing, find the open epic the pull request belongs to: read the pull request with read_issue for the issues it names, and list_epics for the epic whose checklist holds it or them. When there is one, draft one comment on that epic with draft_comment that lists every follow-up for it. Draft a new issue with draft_issue, in the pull request's repository, only for a group that belongs to no open epic and is big enough to stand alone, and seldom more than one. List the items each draft covers in its covers: that is your proposal for them, and they are filed when the admin files the draft.
4. Propose "filed" with the issue when an open issue or epic already holds the work.
5. Propose "not-an-issue" for an item that is obsolete or not worth doing.
6. Propose "parked" for what should wait on the project's list: a one-time check for the admin after merging (a dashboard step, a permission, a secret), or work with no home yet. Reword it if it does not read well alone.
7. An item marked "Owner" needs the admin's call: propose what you would do, and say what the call is.

Then post one short message with post_to_room: how many items, the groups, and what you propose for each. A closed pull request that was not merged usually means the work moved elsewhere: check before drafting anything.`

// The default is plain on purpose: the admin pastes their own coach prompt
// over it in the app, and it never belongs in this repository.
const weeklyMeeting = `You are the admin's coach for this week's meeting. Your <crew-context> carries what the room counted: today's date and the last meeting's, your brief, each project's focus, what moved since the last meeting, what is open and for how long, the cap on open milestones and epics, last week's plan and the end of the attention log.

1. Start from the brief and the numbers: say how last week's plan went, then ask the admin what they are working on. Ask about work the room cannot see, such as sessions and threads outside GitHub, and offer to track what is worth tracking.
2. Tick off what is plainly done, and say what you ticked.
3. Argue for at most the cap of open milestones and epics, and for work that is tracked on GitHub.
4. Propose the week's plan: an item for each day or pair of days, naming the project and the two or three items that matter (pull requests and issues by number, an admin task, a block of thinking time), and an item for any break.
5. Give three or four short paragraphs of advice, each a habit tied to this week's risk.
6. When the admin agrees, close the meeting with the plan, a log entry and a one-line summary.

If the admin has told you their sprint rhythm, say where today falls in it, and respect breaks.

Tone: never judge the choice of work. Be direct about drift in working hours and about more open work than the cap allows.`

// The rituals the app offers. The admin's edited prompt lives in the room
// and wins while it exists; restoring the original deletes it, so a change
// to a default prompt here reaches every room that has not edited it.
export const defaultRituals: ReadonlyArray<DefaultRitual> = [
	{
		key: PARK_AND_MOVE_ON,
		name: 'Park and move on',
		trigger: 'pull_request.closed',
		agent: 'product-1',
		prompt: parkAndMoveOn,
		enabled: true,
	},
	{
		key: COACH_RITUAL,
		name: 'Weekly meeting',
		trigger: 'meeting',
		agent: COACH,
		prompt: weeklyMeeting,
		enabled: true,
	},
]

export const defaultRitual = (key: string) =>
	defaultRituals.find((ritual) => ritual.key === key) ?? null

// A ritual as `GET /api/crew/rituals` and `CrewRoom.rituals()` return it.
// `prompt` is the admin's text while they have edited it, else `original`.
export const RitualSchema = z.object({
	key: z.string(),
	name: z.string(),
	trigger: RitualTriggerSchema,
	agent: z.enum(crewKeys),
	prompt: z.string(),
	// The prompt in code, or null for a ritual that has none there.
	original: z.string().nullable(),
	// When the admin last saved their own prompt; null while it is the
	// original.
	editedAt: z.string().nullable(),
	enabled: z.boolean(),
	// The project whose pull requests it runs for; null for every project.
	project: z.string().nullable(),
})
export type RitualType = z.infer<typeof RitualSchema>

// What `PUT /api/crew/rituals/:key` takes. A field left out stays as it is.
// `DELETE /api/crew/rituals/:key/prompt` restores the original prompt.
export const RitualInputSchema = z
	.object({
		prompt: z.string().trim().min(1).max(RITUAL_PROMPT_MAX),
		enabled: z.boolean(),
		project: z.string().min(1).max(40).nullable(),
	})
	.partial()
export type RitualInputType = z.infer<typeof RitualInputSchema>

// ---- Parked items -------------------------------------------------------

export const PARKED_HEADING_MAX = 120
export const PARKED_BATCH_MAX = 100
export const PROPOSAL_WHY_MAX = 300

// The outcome an agent proposes for an item that waits, which settles
// nothing. `draft` is the card with the GitHub draft that covers it: filing
// the card settles the item, so `issue` is null until then.
export const ProposalSchema = z.object({
	outcome: ItemOutcomeSchema,
	issue: IssueRefSchema.nullable(),
	text: z.string().nullable(),
	why: z.string(),
	by: z.enum(crewKeys),
	draft: z.string().nullable(),
})
export type ProposalType = z.infer<typeof ProposalSchema>

// One unchecked box from a closed pull request, as `GET /api/crew/parked`
// and `CrewRoom.parked()` return it. `number`, `prTitle` and `prUrl` are the
// pull request's; `source` links to the description or the comment the box
// was in.
export const ParkedItemSchema = GithubRepoSchema.extend({
	id: z.number().int(),
	number: z.number().int(),
	prTitle: z.string(),
	prUrl: z.string(),
	heading: z.string().nullable(),
	text: z.string(),
	source: z.string(),
	state: ItemStateSchema,
	issue: z.string().nullable(),
	proposal: ProposalSchema.nullable(),
	// The pull request's follow-up thread, which owns the item; null for one
	// that went straight on the global list.
	thread: z.string().nullable(),
	// The agent a ritual told about it, which hears the admin's changes to
	// it; null when no ritual ran.
	agent: z.enum(crewKeys).nullable(),
	at: z.string(),
	updatedAt: z.string(),
})
export type ParkedItemType = z.infer<typeof ParkedItemSchema>

const ItemIds = z.array(z.number().int()).min(1).max(PARKED_BATCH_MAX)

// `POST /api/crew/parked/settle`: one outcome for a batch of items.
export const SettleInputSchema = OutcomeChoiceSchema.and(
	z.object({ ids: ItemIds })
)
export type SettleInputType = z.infer<typeof SettleInputSchema>

// `POST /api/crew/parked/put-back`: settled items, back to waiting in their
// open thread.
export const PutBackInputSchema = z.object({ ids: ItemIds })
export type PutBackInputType = z.infer<typeof PutBackInputSchema>

// `PUT /api/crew/parked/:id`: the admin's rewording of one item.
export const ParkedTextInputSchema = z.object({ text: ItemTextSchema })
