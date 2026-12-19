import { env } from 'cloudflare:workers'
import { validator } from 'hono/validator'
import { z } from 'zod'
import {
	ParkedStateInputSchema,
	ParkedTextInputSchema,
	PARKED_BATCH_MAX,
	RitualInputSchema,
} from '../shared/rituals'
import { githubFor } from '../worker/crew/github'
import {
	boxesOf,
	PARKED_COMMENTS_READ,
	type ClosedPullRequest,
} from '../worker/crew/parked'
import type { createApi } from '../worker/api'
import { deliver, roomFor } from './crew'

type Room = Awaited<ReturnType<typeof roomFor>>

// A pull request closed: the room parks what it left unchecked, in its
// description and its comments, then tells each ritual on for it about
// what is new, in the thread under the pull request's line. Runs after the
// webhook has answered, for every delivery of the close, so a failure is
// logged and GitHub's redelivery tries again.
export async function pullRequestClosed(room: Room, pr: ClosedPullRequest) {
	try {
		const runs = await room.parkPullRequest(
			pr,
			boxesOf(pr, await readComments(pr))
		)
		await Promise.all(
			runs.map(({ agent, body, attributes, run, shared }) =>
				deliver(agent, 'ritual.run', body, attributes, run, shared).catch(
					(error: unknown) =>
						console.error(`Could not run a ritual for ${agent}`, error)
				)
			)
		)
	} catch (error) {
		console.error('Could not park a closed pull request', error)
	}
}

// Without the GitHub App, or when GitHub fails, the description alone is
// read.
async function readComments(pr: ClosedPullRequest) {
	try {
		const github = githubFor(env, pr.repo)
		return github ? await github.comments(pr.number, PARKED_COMMENTS_READ) : []
	} catch (error) {
		console.error('Could not read a pull request comments', error)
		return []
	}
}

const json = <S extends z.ZodType>(schema: S, error: string) =>
	validator('json', (value, c) => {
		const parsed = schema.safeParse(value)
		return parsed.success ? parsed.data : c.json({ error }, 400)
	})

// The rituals and the parked items, for the details panels and the
// settings page (README, "Rituals").
export function ritualRoutes(api: ReturnType<typeof createApi>) {
	api.get('/crew/rituals', async (c) =>
		c.json({ rituals: await (await roomFor()).rituals() })
	)

	api.put(
		'/crew/rituals/:key',
		json(RitualInputSchema, 'Send { prompt?, enabled?, project? }'),
		async (c) => {
			const saved = await (
				await roomFor()
			).setRitual(c.req.param('key'), c.req.valid('json'))
			return saved.ok
				? c.json(saved.ritual)
				: c.json({ error: saved.error }, saved.status)
		}
	)

	api.delete('/crew/rituals/:key/prompt', async (c) => {
		const saved = await (
			await roomFor()
		).restoreRitualPrompt(c.req.param('key'))
		return saved.ok
			? c.json(saved.ritual)
			: c.json({ error: saved.error }, saved.status)
	})

	api.get('/crew/parked', async (c) =>
		c.json({ items: await (await roomFor()).parked() })
	)

	api.post(
		'/crew/parked/state',
		json(
			ParkedStateInputSchema,
			`Send { ids, state, issue? }, at most ${PARKED_BATCH_MAX} ids; filed needs the issue`
		),
		async (c) =>
			c.json(await (await roomFor()).setParkedState(c.req.valid('json')))
	)

	api.put(
		'/crew/parked/:id',
		validator('param', (value, c) => {
			const id = z.coerce.number().int().safeParse(value.id)
			return id.success
				? { id: id.data }
				: c.json({ error: 'No such item' }, 404)
		}),
		json(ParkedTextInputSchema, 'Send { text }'),
		async (c) => {
			const ok = await (
				await roomFor()
			).editParked(c.req.valid('param').id, c.req.valid('json').text)
			return ok ? c.json({ ok }) : c.json({ error: 'No such item' }, 404)
		}
	)
}
