import { z } from 'zod'
import {
	activeCrew,
	crewKeys,
	githubAccess,
	RepoSchema,
	sameRepo,
	type CrewKey,
} from './crew'

// A fleet standard: a practice every repository of every project should
// adopt, such as "every repository has a /ship-pr skill". The admin keeps
// them in the Ready Room; each repository meets one, delegates it, differs
// from it with the admin's sign-off, or has not got to it yet.

export const STANDARD_NAME_MAX = 60
export const STANDARD_RULE_MAX = 400
export const STANDARD_TEMPLATE_MAX = 8000
export const STANDARD_DETECT_MAX = 1000
export const STANDARD_NOTES_MAX = 4000
export const ADOPTION_NOTE_MAX = 300

// `proposed` waits on its card until the admin keeps it (`in-force`) or not
// (`dropped`). A retired standard keeps its adoption rows as history.
export const StandardStatusSchema = z.enum([
	'proposed',
	'in-force',
	'retired',
	'dropped',
])
export type StandardStatusType = z.infer<typeof StandardStatusSchema>

const text = (max: number) => z.string().trim().max(max)

// What the admin writes for a standard (`POST /api/standards`), and what an
// agent proposes. The templates are Markdown; `detect` says how to find the
// old pattern in a repository: a path, a grep, a thing to look for.
export const StandardInputSchema = z.object({
	name: text(STANDARD_NAME_MAX).min(1),
	rule: text(STANDARD_RULE_MAX).min(1),
	minimal: text(STANDARD_TEMPLATE_MAX),
	fuller: text(STANDARD_TEMPLATE_MAX),
	detect: text(STANDARD_DETECT_MAX),
})
export type StandardInputType = z.input<typeof StandardInputSchema>

// What the admin sends to `PUT /api/standards/:id`: every field, and whether
// it is in force or retired. `notes` is sent only when the admin changed
// them, so a save never undoes notes an agent wrote while the form was open.
export const StandardEditSchema = StandardInputSchema.extend({
	notes: text(STANDARD_NOTES_MAX).optional(),
	status: z.enum(['in-force', 'retired']),
})
export type StandardEditType = z.input<typeof StandardEditSchema>

export const StandardSchema = z.object({
	id: z.number(),
	name: z.string(),
	rule: z.string(),
	minimal: z.string(),
	fuller: z.string(),
	detect: z.string(),
	// Notes from adopting it, which the admin and the agents write, so the
	// next repository goes faster.
	notes: z.string(),
	status: StandardStatusSchema,
	// For a standard an agent proposed: the agent, and why.
	proposedBy: z.enum(crewKeys).nullable(),
	why: z.string().nullable(),
	// The agent the admin asked to sweep it across the repositories, and when.
	sweep: z.object({ agent: z.enum(crewKeys), at: z.string() }).nullable(),
	at: z.string(),
	updatedAt: z.string(),
})
export type StandardType = z.infer<typeof StandardSchema>

// A repository with no adoption row has not got to the standard yet, the
// same as `not-yet`. Only the admin sets `differs`, which is their sign-off.
export const AdoptionStateSchema = z.enum([
	'meets',
	'delegated',
	'differs',
	'not-yet',
])
export type AdoptionStateType = z.infer<typeof AdoptionStateSchema>

export const adoptionLabels: Record<AdoptionStateType, string> = {
	meets: 'Meets',
	delegated: 'Delegated',
	differs: 'Differs',
	'not-yet': 'Not yet',
}

// A calendar day, YYYY-MM-DD, that exists.
export const DaySchema = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
	.refine((day) => {
		// Zod runs this after a failed regex too, and an Invalid Date throws
		// on toISOString.
		const date = new Date(`${day}T00:00:00Z`)
		return (
			!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day
		)
	}, 'No such day')

// One repository's adoption of one standard. `note` is what it was
// delegated to, why it differs, or a note on meeting it or not yet.
export const AdoptionSchema = z.object({
	standard: z.number(),
	project: z.string(),
	repo: z.string(),
	state: AdoptionStateSchema,
	note: z.string(),
	// When the admin reviews a repository that differs.
	reviewAt: z.string().nullable(),
	// `admin:<uid>` or an agent's key, and the name to show.
	by: z.string(),
	byName: z.string(),
	at: z.string(),
})
export type AdoptionType = z.infer<typeof AdoptionSchema>

// What the admin sends to `PUT /api/standards/:id/adoption`. Delegated
// needs what to; differs needs why and a review date, and only differs
// keeps one.
export const AdoptionInputSchema = z
	.object({
		repo: RepoSchema,
		state: AdoptionStateSchema,
		note: text(ADOPTION_NOTE_MAX),
		reviewAt: DaySchema.nullable().default(null),
	})
	.superRefine((input, ctx) => {
		if (input.state === 'delegated' && !input.note) {
			ctx.addIssue({
				code: 'custom',
				path: ['note'],
				message: 'Say what it is delegated to',
			})
		}
		if (input.state === 'differs' && (!input.note || !input.reviewAt)) {
			ctx.addIssue({
				code: 'custom',
				path: ['reviewAt'],
				message: 'Say why it differs, and when to review it',
			})
		}
	})
	.transform((input) => ({
		...input,
		reviewAt: input.state === 'differs' ? input.reviewAt : null,
	}))
export type AdoptionInputType = z.input<typeof AdoptionInputSchema>

// What the admin sends to `POST /api/standards/:id/sweep`.
export const SweepInputSchema = z.object({ agent: z.enum(crewKeys) })

// `GET /api/standards`: every standard but dropped proposals, oldest first,
// and every adoption row.
export const StandardsSchema = z.object({
	standards: z.array(StandardSchema),
	adoption: z.array(AdoptionSchema),
})
export type StandardsType = z.infer<typeof StandardsSchema>

export const adoptionOf = (
	adoption: ReadonlyArray<AdoptionType>,
	standard: number,
	repo: string
) =>
	adoption.find(
		(row) => row.standard === standard && sameRepo(row.repo, repo)
	) ?? null

// Not yet: no row, or a row that says so.
export const isOpen = (row: AdoptionType | null) =>
	!row || row.state === 'not-yet'

// Not yet, and nobody has noted anything on it, such as an issue drafted
// for it: what a sweep still has to start on.
export const untouched = (row: AdoptionType | null) => isOpen(row) && !row?.note

// A differing repository whose review day is before `today` (YYYY-MM-DD).
export const reviewOverdue = (row: AdoptionType | null, today: string) =>
	row?.state === 'differs' && !!row.reviewAt && row.reviewAt < today

// How a project stands against the standards in force: how many have a
// repository not there yet, and how many reviews are overdue.
export function projectStanding(
	standards: ReadonlyArray<StandardType>,
	adoption: ReadonlyArray<AdoptionType>,
	repos: ReadonlyArray<string>,
	today: string
) {
	const inForce = standards.filter((s) => s.status === 'in-force')
	return {
		notYet: inForce.filter((s) =>
			repos.some((repo) => isOpen(adoptionOf(adoption, s.id, repo)))
		).length,
		overdue: inForce.reduce(
			(count, s) =>
				count +
				repos.filter((repo) =>
					reviewOverdue(adoptionOf(adoption, s.id, repo), today)
				).length,
			0
		),
	}
}

export const plural = (count: number, one: string, many: string) =>
	`${count} ${count === 1 ? one : many}`

// "2 standards not yet met, 1 review overdue", or that all are settled.
export function standingLine(standing: { notYet: number; overdue: number }) {
	const parts = [
		standing.notYet
			? `${plural(standing.notYet, 'standard', 'standards')} not yet met`
			: '',
		standing.overdue
			? `${plural(standing.overdue, 'review', 'reviews')} overdue`
			: '',
	].filter(Boolean)
	return parts.join(', ') || 'every standard settled'
}

// A sweep drafts an issue for each open repository, so it goes to a started
// agent that can draft on GitHub.
export const canSweep = (agent: CrewKey) =>
	githubAccess[agent] === 'write' && activeCrew.includes(agent)

// Whether each repository is settled on a standard: meets it, delegates it,
// or differs with the admin's sign-off.
export const settledRow = (
	standard: Pick<StandardType, 'id'>,
	adoption: ReadonlyArray<AdoptionType>,
	repos: ReadonlyArray<string>
) => repos.map((repo) => !isOpen(adoptionOf(adoption, standard.id, repo)))

// settledRow for each standard, in order.
export const settledGrid = (
	standards: ReadonlyArray<StandardType>,
	adoption: ReadonlyArray<AdoptionType>,
	repos: ReadonlyArray<string>
) => standards.map((standard) => settledRow(standard, adoption, repos))
