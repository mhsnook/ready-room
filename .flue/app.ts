import { setProvider } from '@flue/runtime'
import { env } from 'cloudflare:workers'
import { validator } from 'hono/validator'
import { z } from 'zod'
import {
	adminAuthor,
	CharterEntrySchema,
	crewKeys,
	ThreadStartSchema,
	THREAD_TITLE_MAX,
	WrapUpChoicesSchema,
	BriefEditSchema,
	GithubDraftSchema,
	StepActionSchema,
	isCrewKey,
	isRoomKey,
	MAX_UPLOAD_BYTES,
	MAX_IMAGES_PER_MESSAGE,
	PainterStyleInputSchema,
	roomKeys,
	MessagePlaceSchema,
	READY_ROOM,
	PlaceSchema,
	SharedPlaceSchema,
	ProjectSchema,
	projectPlace,
	RoutingSchema,
} from '../shared/crew'
import { SettleInputSchema } from '../shared/pull-request-items'
import { FocusInputSchema } from '../shared/focus'
import { VERIFY_AGENT, VerifyRequestSchema } from '../shared/verify'
import { ProjectDataInputSchema } from '../shared/project-data'
import {
	AdoptionInputSchema,
	StandardEditSchema,
	StandardInputSchema,
	SweepInputSchema,
} from '../shared/standards'
import {
	KEPT_BATCH_MAX,
	KeptDeleteSchema,
	KeptMoveSchema,
} from '../shared/kept'
import { restoreSummary } from '../worker/crew/documents'
import {
	githubWebhook,
	LIVE_RETRY_MS,
	MAX_WEBHOOK_BYTES,
	verifyGithubSignature,
} from '../worker/crew/github-log'
import { MAIN_RUN } from '../worker/crew/runs'
import { closedPullRequestOf } from '../worker/crew/parked'
import { createApi } from '../worker/api'
import {
	checkSourceUrl,
	FeedbackReadError,
	projectFeedback,
	readProjectFeedback,
	triageAbout,
	triageBatch,
	TRIAGE_HOLD_MS,
} from '../worker/feedback'
import {
	FeedbackSourceInputSchema,
	feedbackSecretName,
	type FeedbackListType,
} from '../shared/feedback'
import { imageInfo, verifyImageLink } from '../worker/images'
import { SVG_POLICY } from '../worker/svg'
import { crewProvider } from '../worker/models'
import { fauxCrewProvider } from '../worker/faux-model'
import { deliver, roomFor, startTriage, wake } from './crew'
import { requestBrief } from './weekly'
import { pullRequestClosed, ritualRoutes } from './rituals'
import { handbookRoutes } from './handbook'
import { OpenWorkCapInputSchema } from '../shared/weekly-plan'

setProvider(
	env.CREW_FAUX_MODEL === 'on'
		? fauxCrewProvider([
				env.CREW_MODEL,
				env.MODEL_COMMAND_2,
				env.MODEL_PRODUCT_1,
				env.MODEL_PRODUCT_2,
			])
		: crewProvider(env.AI, env.AI_GATEWAY_ID)
)

// worker/api.ts checks the admin on every /api route. These routes add the
// crew room and the agents to that app.

const api = createApi(async (project) =>
	(await roomFor()).dataTarget(project ? { project } : {}, null, 'activity')
)

// A JSON body that fails its schema answers 400, and an :id that is not a
// number 404, with `error`.
const json = <S extends z.ZodType>(schema: S, error: string) =>
	validator('json', (value, c) => {
		const parsed = schema.safeParse(value)
		return parsed.success ? parsed.data : c.json({ error }, 400)
	})
const numericId = (error: string) =>
	validator('param', (value, c) => {
		const id = z.coerce.number().int().safeParse(value.id)
		return id.success ? { id: id.data } : c.json({ error }, 404)
	})

const AdminMessage = z
	.object({
		body: z.string().trim().max(8000),
		images: z.array(z.number().int()).max(MAX_IMAGES_PER_MESSAGE).default([]),
	})
	.refine((message) => !!message.body || message.images.length > 0)

const imageHeaders = (mimeType: string) => ({
	'content-type': mimeType,
	'x-content-type-options': 'nosniff',
})

api.get('/crew/room', async (c) => {
	// The app loads this first, so the room learns the origin it is served
	// on, which the painter's signed links need.
	const room = await roomFor()
	const place = SharedPlaceSchema.safeParse(c.req.query('place') ?? READY_ROOM)
	if (!place.success) return c.json({ error: 'No such room' }, 404)
	return c.json(
		await room.snapshot(
			c.get('admin').uid,
			new URL(c.req.url).origin,
			place.data
		)
	)
})

// Each project's feedback, read from the endpoint it serves when the page
// loads (worker/feedback.ts). ?open=1 lists only what the crew has not
// triaged yet.
const feedbackDeps = async () => ({
	env: env as unknown as Record<string, unknown>,
	fetch: (input: string, init: RequestInit) => fetch(input, init),
	room: await roomFor(),
	now: new Date(),
})

api.get('/feedback', async (c) => {
	const deps = await feedbackDeps()
	const [projects, sources] = await Promise.all([
		deps.room.projects(),
		deps.room.feedbackSources(),
	])
	const open = c.req.query('open') === '1'
	return c.json({
		projects: await Promise.all(
			projects.map((project) =>
				projectFeedback(
					project,
					sources.find((source) => source.project === project.key),
					{ ...deps, open }
				)
			)
		),
	} satisfies FeedbackListType)
})

const feedbackProject = validator('param', async (value, c) => {
	const projects = await (await roomFor()).projects()
	return projects.some((project) => project.key === value.key)
		? { key: value.key }
		: c.json({ error: 'No such project' }, 404)
})

// The admin sets where a project serves its feedback. The token is the
// project's own Worker secret, which only `wrangler secret put` sets.
api.put(
	'/feedback/sources/:key',
	feedbackProject,
	json(FeedbackSourceInputSchema, 'Send { url }'),
	async (c) => {
		const { key } = c.req.valid('param')
		const checked = checkSourceUrl(c.req.valid('json').url)
		if (!checked.ok) return c.json({ error: checked.error }, 400)
		await (
			await roomFor()
		).saveFeedbackSource({
			project: key,
			url: checked.url,
			secret: feedbackSecretName(key),
		})
		return c.json({ ok: true })
	}
)

api.delete('/feedback/sources/:key', feedbackProject, async (c) => {
	await (await roomFor()).removeFeedbackSource(c.req.valid('param').key)
	return c.json({ ok: true })
})

// Hands a project's oldest untriaged items to a triage run, which gets their
// text in its first message and keeps it nowhere else.
api.post(
	'/feedback/triage',
	json(z.object({ project: z.string() }), 'Send { project }'),
	async (c) => {
		const { project } = c.req.valid('json')
		const deps = await feedbackDeps()
		const source = (await deps.room.feedbackSources()).find(
			(row) => row.project === project
		)
		if (!source) {
			return c.json({ error: 'This project has no feedback source' }, 409)
		}
		const at = new Date()
		const held = await deps.room.feedbackOfferedSince(
			project,
			new Date(at.getTime() - TRIAGE_HOLD_MS).toISOString()
		)
		let batch: ReturnType<typeof triageBatch>
		let waiting: number
		try {
			const { read, triaged } = await readProjectFeedback(source, deps)
			waiting = read.items.filter((item) => !triaged.has(item.id)).length
			batch = triageBatch(read.items, new Set([...triaged, ...held]))
		} catch (error) {
			if (!(error instanceof FeedbackReadError)) throw error
			return c.json({ error: error.message }, 502)
		}
		if (!batch.length && waiting) {
			return c.json(
				{
					error:
						'A triage run already has these items. Its results appear here within a few minutes',
				},
				409
			)
		}
		if (!batch.length) return c.json({ count: 0 })
		const about = (await deps.room.projects()).find(
			(row) => row.key === project
		)
		if (!about) return c.json({ error: 'No such project' }, 404)
		await deps.room.offerFeedback(
			project,
			batch.map((item) => item.id)
		)
		await startTriage(
			'product-1',
			at,
			{ key: project, about: triageAbout(about) },
			batch
		)
		return c.json({ count: batch.length })
	}
)

api.get('/projects', async (c) =>
	c.json({ projects: await (await roomFor()).projects() })
)

api.post('/projects', json(ProjectSchema, 'Send a project'), async (c) => {
	const project = c.req.valid('json')
	// Refused here and not in ProjectSchema, which also reads the projects
	// there are.
	if (project.key === 'p') {
		return c.json(
			{ error: 'The key "p" is taken by pull requests\' items, as in p#41' },
			400
		)
	}
	const saved = await (await roomFor()).saveProject(project, true)
	return saved.ok
		? c.json({ ok: true })
		: c.json({ error: saved.error }, saved.status)
})

api.put('/projects/:key', json(ProjectSchema, 'Send a project'), async (c) => {
	const project = c.req.valid('json')
	if (project.key !== c.req.param('key')) {
		return c.json({ error: 'No such project' }, 404)
	}
	const saved = await (await roomFor()).saveProject(project, false)
	return saved.ok
		? c.json({ ok: true })
		: c.json({ error: saved.error }, saved.status)
})

// Rules count only for a project the room has.
const projectParam = validator('param', async (value, c) => {
	const projects = await (await roomFor()).projects()
	return projects.some((project) => project.key === value.key)
		? { place: projectPlace(value.key) }
		: c.json({ error: 'No such project' }, 404)
})

api.get('/projects/:key/charter', projectParam, async (c) =>
	c.json(await (await roomFor()).charter(c.req.valid('param').place))
)

// A rule the admin writes is kept at once.
api.post(
	'/projects/:key/charter',
	projectParam,
	json(z.object({ text: z.string().trim().min(1).max(300) }), 'Send { text }'),
	async (c) => {
		const id = await (
			await roomFor()
		).addCharter(c.req.valid('param').place, 'rule', c.req.valid('json').text)
		return c.json({ id })
	}
)

api.get('/focus', async (c) => c.json(await (await roomFor()).focus()))

api.put(
	'/projects/:key/focus',
	json(FocusInputSchema, 'Send { state, stance, milestone }'),
	async (c) => {
		const saved = await (
			await roomFor()
		).setFocus(c.req.param('key'), c.req.valid('json'))
		return saved
			? c.json({ ok: true })
			: c.json({ error: 'No such project' }, 404)
	}
)

// Fleet standards: only the admin writes one, or signs off on a repository
// that differs from it (worker/crew/standards.ts).
api.get('/standards', async (c) => c.json(await (await roomFor()).standards()))

api.post(
	'/standards',
	json(StandardInputSchema, 'Send { name, rule, minimal, fuller, detect }'),
	async (c) => {
		const added = await (await roomFor()).addStandard(c.req.valid('json'))
		return 'id' in added ? c.json(added) : c.json(added, 409)
	}
)

api.put(
	'/standards/:id',
	numericId('No such standard'),
	json(
		StandardEditSchema,
		'Send { name, rule, minimal, fuller, detect, notes, status }'
	),
	async (c) => {
		const edited = await (
			await roomFor()
		).editStandard(c.req.valid('param').id, c.req.valid('json'))
		return 'ok' in edited
			? c.json({ ok: true })
			: c.json({ error: edited.error }, edited.status)
	}
)

api.put(
	'/standards/:id/adoption',
	numericId('No such standard'),
	json(AdoptionInputSchema, 'Send { repo, state, note, reviewAt }'),
	async (c) => {
		const admin = c.get('admin')
		const set = await (
			await roomFor()
		).setAdoptionByAdmin(c.req.valid('param').id, c.req.valid('json'), {
			uid: admin.uid,
			name: admin.name,
		})
		return set.ok
			? c.json({ ok: true })
			: c.json({ error: set.error }, set.status)
	}
)

api.post(
	'/standards/:id/sweep',
	numericId('No such standard'),
	json(SweepInputSchema, 'Send { agent }'),
	async (c) => {
		const swept = await (
			await roomFor()
		).sweepStandard(c.req.valid('param').id, c.req.valid('json').agent)
		return swept.ok
			? c.json({ todo: swept.todo })
			: c.json({ error: swept.error }, swept.status)
	}
)
api.get('/data', async (c) => c.json(await (await roomFor()).dataReaders()))

// Only the admin sets a project's database reader; no agent tool writes it.
api.put(
	'/projects/:key/data',
	json(ProjectDataInputSchema, 'Send { connection, activityQueries, notes }'),
	async (c) => {
		const saved = await (
			await roomFor()
		).setProjectData(c.req.param('key'), c.req.valid('json'))
		return saved.ok
			? c.json({ ok: true })
			: c.json({ error: saved.error }, saved.status)
	}
)

api.delete('/projects/:key/data', async (c) => {
	const removed = await (await roomFor()).removeProjectData(c.req.param('key'))
	return removed
		? c.json({ ok: true })
		: c.json({ error: 'This project has no database reader' }, 404)
})

api.delete('/projects/:key', async (c) => {
	const removed = await (await roomFor()).removeProject(c.req.param('key'))
	return removed
		? c.json({ ok: true })
		: c.json({ error: 'No such project' }, 404)
})

api.get('/crew/runs', async (c) => {
	return c.json(await (await roomFor()).runs())
})

api.post(
	'/crew/seen',
	json(z.object({ place: MessagePlaceSchema }), 'Send { place }'),
	async (c) => {
		await (
			await roomFor()
		).markSeen(c.get('admin').uid, c.req.valid('json').place)
		return c.json({ ok: true })
	}
)

api.post(
	'/crew/messages',
	json(
		AdminMessage.and(
			z.object({
				place: SharedPlaceSchema,
				// The place the admin picked from the chip, or null for CLEF.
				routing: RoutingSchema.nullable(),
			})
		),
		'Send { body, images?, routing }, with text or images'
	),
	async (c) => {
		const input = c.req.valid('json')
		const admin = c.get('admin')
		const room = await roomFor()
		const images = await room.findImages(input.images)
		if (!images) return c.json({ error: 'One of those images is gone' }, 400)
		const { message, wake: wakes } = await room.postFromAdmin({
			place: input.place,
			uid: admin.uid,
			name: admin.name,
			body: input.body,
			images,
			routing: input.routing,
		})
		await wake(wakes, admin.name)
		return c.json(message)
	}
)

api.post(
	'/crew/messages/:id/answer',
	json(
		z.object({
			actionId: z.string().min(1),
			feedback: z.string().trim().max(2000).optional(),
			// On a dismissal of a brief or a report: the older ones too.
			older: z.boolean().optional(),
			// On Close thread on a wrap-up card: the admin's ticks.
			wrapUp: WrapUpChoicesSchema.optional(),
		}),
		'Send { actionId, feedback?, older?, wrapUp? }'
	),
	async (c) => {
		const admin = c.get('admin')
		const input = c.req.valid('json')
		const result = await (
			await roomFor()
		).answer({
			messageId: c.req.param('id'),
			actionId: input.actionId,
			feedback: input.feedback || null,
			uid: admin.uid,
			name: admin.name,
			older: input.older,
			wrapUp: input.wrapUp,
		})
		if (!result.ok) return c.json({ error: result.error }, result.status)
		await Promise.all(
			result.reports.map((report) =>
				deliver(
					report.agent,
					'crew.answer',
					report.body,
					undefined,
					report.run
				).catch(logFailedDelivery)
			)
		)
		return c.json({ ok: true })
	}
)

// Files a "github" card's draft, as the admin edited it, on GitHub.
api.post(
	'/crew/messages/:id/file',
	json(
		z.object({
			draft: GithubDraftSchema,
			note: z.string().trim().max(2000).optional(),
		}),
		'Send { draft, note? }'
	),
	async (c) => {
		const admin = c.get('admin')
		const filed = await (
			await roomFor()
		).fileDraft({
			messageId: c.req.param('id'),
			draft: c.req.valid('json').draft,
			note: c.req.valid('json').note || null,
			uid: admin.uid,
			name: admin.name,
		})
		if (!filed.ok) return c.json({ error: filed.error }, filed.status)
		await deliver(
			filed.agent,
			'crew.answer',
			filed.report,
			undefined,
			filed.run
		).catch(logFailedDelivery)
		return c.json({ url: filed.url })
	}
)

api.post(
	'/crew/messages/:id/correct',
	json(z.object({ routing: RoutingSchema }), 'Send { routing }'),
	async (c) => {
		const admin = c.get('admin')
		const result = await (
			await roomFor()
		).correct({
			messageId: c.req.param('id'),
			uid: admin.uid,
			routing: c.req.valid('json').routing,
		})
		if (!result.ok) return c.json({ error: result.error }, result.status)
		await wake(result.wake, admin.name)
		return c.json(result.message)
	}
)

// `:id` is the admin's message that the agents answered side by side.
api.put(
	'/crew/messages/:id/pick',
	json(
		z.object({
			answer: z.string().min(1),
			why: z.string().trim().max(1000).optional(),
		}),
		'Send { answer, why? }'
	),
	async (c) => {
		const { answer, why } = c.req.valid('json')
		const result = await (
			await roomFor()
		).pickAnswer({
			messageId: c.req.param('id'),
			answer,
			why: why || null,
			name: c.get('admin').name,
		})
		if (!result.ok) return c.json({ error: result.error }, result.status)
		return c.json(result.message)
	}
)

api.delete('/crew/messages/:id/pick', async (c) => {
	const result = await (
		await roomFor()
	).pickAnswer({
		messageId: c.req.param('id'),
		answer: null,
		why: null,
		name: c.get('admin').name,
	})
	if (!result.ok) return c.json({ error: result.error }, result.status)
	return c.json(result.message)
})

api.get('/crew/agents/:agent', async (c) => {
	const agent = c.req.param('agent')
	if (!isCrewKey(agent)) {
		return c.json({ error: `Crew members are ${crewKeys.join(', ')}` }, 404)
	}
	return c.json(await (await roomFor()).workspace(agent))
})

api.delete(
	'/crew/agents/:agent/memory/:id',
	numericId('No memory there'),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No memory there' }, 404)
		const { id } = c.req.valid('param')
		const ok = await (await roomFor()).forget(agent, id, 'admin', MAIN_RUN)
		return ok
			? c.json({ ok })
			: c.json({ error: 'No memory with that id' }, 404)
	}
)

api.patch(
	'/crew/agents/:agent/memory/:id',
	numericId('No memory there'),
	json(z.object({ text: z.string().trim().min(1).max(2000) }), 'Send { text }'),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No memory there' }, 404)
		const ok = await (
			await roomFor()
		).editMemory(agent, c.req.valid('param').id, c.req.valid('json').text)
		return ok
			? c.json({ ok })
			: c.json({ error: 'No memory with that id' }, 404)
	}
)

api.post(
	'/crew/agents/:agent/memory',
	json(z.object({ text: z.string().trim().min(1).max(2000) }), 'Send { text }'),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No crew member there' }, 404)
		const id = await (
			await roomFor()
		).addMemoryForAgent(agent, c.req.valid('json').text)
		return c.json({ id })
	}
)

const TodoText = z.string().trim().min(1).max(200)
const TodoNote = z.string().trim().max(80)

api.post(
	'/crew/agents/:agent/todos',
	json(
		z.object({ text: TodoText, note: TodoNote.optional() }),
		'Send { text, note? }'
	),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No crew member there' }, 404)
		const { text, note } = c.req.valid('json')
		const id = await (
			await roomFor()
		).addTodoForAgent(agent, text, note || null)
		return c.json({ id })
	}
)

api.patch(
	'/crew/agents/:agent/todos/:id',
	numericId('No to-do there'),
	json(
		z.object({
			text: TodoText.optional(),
			note: TodoNote.nullable().optional(),
			done: z.boolean().optional(),
		}),
		'Send { text?, note?, done? }'
	),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No to-do there' }, 404)
		const change = c.req.valid('json')
		const ok = await (
			await roomFor()
		).editTodoForAgent(agent, c.req.valid('param').id, {
			...change,
			...(change.note !== undefined ? { note: change.note || null } : {}),
		})
		return ok ? c.json({ ok }) : c.json({ error: 'No to-do with that id' }, 404)
	}
)

api.delete(
	'/crew/agents/:agent/todos/:id',
	numericId('No to-do there'),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No to-do there' }, 404)
		const ok = await (
			await roomFor()
		).deleteTodoForAgent(agent, c.req.valid('param').id)
		return ok ? c.json({ ok }) : c.json({ error: 'No to-do with that id' }, 404)
	}
)

api.patch(
	'/crew/agents/:agent/open-items/:id',
	numericId('No open item there'),
	json(
		z.object({ title: z.string().trim().min(1).max(120) }),
		'Send { title }'
	),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No open item there' }, 404)
		const ok = await (
			await roomFor()
		).editOpenItemForAgent(
			agent,
			c.req.valid('param').id,
			c.req.valid('json').title
		)
		return ok
			? c.json({ ok })
			: c.json({ error: 'No open item with that id' }, 404)
	}
)

// Closes the item: it stops waiting on the admin.
api.delete(
	'/crew/agents/:agent/open-items/:id',
	numericId('No open item there'),
	async (c) => {
		const agent = c.req.param('agent')
		if (!isCrewKey(agent)) return c.json({ error: 'No open item there' }, 404)
		const ok = await (
			await roomFor()
		).closeOpenItemForAgent(agent, c.req.valid('param').id)
		return ok
			? c.json({ ok })
			: c.json({ error: 'No open item with that id' }, 404)
	}
)

const roomParam = validator('param', (value, c) =>
	isRoomKey(value.room)
		? { room: value.room }
		: c.json({ error: `Rooms are ${roomKeys.join(', ')}` }, 404)
)

api.get('/crew/rooms/:room', roomParam, async (c) => {
	return c.json(
		await (
			await roomFor()
		).agentRoom(c.get('admin').uid, c.req.valid('param').room)
	)
})

// Where a message lives, for a `msg:` link in any text.
api.get('/crew/messages/:id/place', async (c) => {
	const place = await (await roomFor()).messagePlace(c.req.param('id'))
	return place ? c.json(place) : c.json({ error: 'No such message' }, 404)
})

// `?opened=<root>,<root>`: older threads the app opened by a link, listed too.
api.get('/crew/threads', async (c) => {
	const opened = (c.req.query('opened') ?? '')
		.split(',')
		.filter(Boolean)
		.slice(0, 50)
	return c.json(await (await roomFor()).threads(c.get('admin').uid, opened))
})

api.post(
	'/crew/rooms/:room/messages',
	roomParam,
	json(AdminMessage, 'Send { body, images? }, with text or images'),
	async (c) => {
		const admin = c.get('admin')
		const input = c.req.valid('json')
		const room = await roomFor()
		const images = await room.findImages(input.images)
		if (!images) return c.json({ error: 'One of those images is gone' }, 400)
		const { message, wake: wakes } = await room.postToRoom({
			uid: admin.uid,
			name: admin.name,
			room: c.req.valid('param').room,
			body: input.body,
			images,
		})
		await wake(wakes, admin.name)
		return c.json(message)
	}
)

// A thread in any room (README, "Threads").
api.post(
	'/crew/threads',
	json(
		z.object({
			place: PlaceSchema,
			start: ThreadStartSchema,
			body: z.string().trim().max(8000).default(''),
			images: z.array(z.number().int()).max(MAX_IMAGES_PER_MESSAGE).default([]),
			// The admin's pick from the chip for the first message, in a shared
			// room, as in /crew/messages.
			routing: RoutingSchema.nullable().default(null),
		}),
		'Send { place, start, body?, images?, routing? }'
	),
	async (c) => {
		const admin = c.get('admin')
		const input = c.req.valid('json')
		const room = await roomFor()
		const images = await room.findImages(input.images)
		if (!images) return c.json({ error: 'One of those images is gone' }, 400)
		const started = await room.startThread({
			uid: admin.uid,
			name: admin.name,
			place: input.place,
			start: input.start,
			body: input.body,
			images,
			routing: input.routing,
		})
		if (!started.ok) return c.json({ error: started.error }, started.status)
		await wake(started.wake, admin.name)
		return c.json(started.thread)
	}
)

api.post(
	'/crew/threads/:root/messages',
	json(
		AdminMessage.and(
			z.object({
				// The admin's pick from the chip in a shared room's thread, or
				// null for CLEF.
				routing: RoutingSchema.nullable().default(null),
			})
		),
		'Send { body, images?, routing? }, with text or images'
	),
	async (c) => {
		const admin = c.get('admin')
		const input = c.req.valid('json')
		const room = await roomFor()
		const images = await room.findImages(input.images)
		if (!images) return c.json({ error: 'One of those images is gone' }, 400)
		const posted = await room.postToThread({
			uid: admin.uid,
			name: admin.name,
			root: c.req.param('root'),
			body: input.body,
			images,
			routing: input.routing,
		})
		if (!posted.ok) return c.json({ error: posted.error }, posted.status)
		await wake(posted.wake, admin.name)
		return c.json(posted.message)
	}
)

api.post('/crew/threads/:root/close', async (c) => {
	const admin = c.get('admin')
	const closed = await (
		await roomFor()
	).closeThread({ uid: admin.uid, name: admin.name, root: c.req.param('root') })
	if (!closed.ok) return c.json({ error: closed.error }, closed.status)
	return c.json(closed.thread)
})

api.post('/crew/threads/:root/reopen', async (c) => {
	const reopened = await (
		await roomFor()
	).reopenThread({ uid: c.get('admin').uid, root: c.req.param('root') })
	if (!reopened.ok) return c.json({ error: reopened.error }, reopened.status)
	return c.json(reopened.thread)
})

api.post(
	'/crew/threads/:root/settle',
	json(
		SettleInputSchema,
		'Send { id, to }, with to.as an outcome; filed needs its ref'
	),
	async (c) => {
		const settled = await (
			await roomFor()
		).settleInThread(c.req.param('root'), [c.req.valid('json')])
		if (!settled.ok) return c.json({ error: settled.error }, settled.status)
		return c.json(settled.thread)
	}
)

api.put(
	'/crew/threads/:root/title',
	json(
		z.object({ title: z.string().max(THREAD_TITLE_MAX) }),
		`Send { title }, at most ${THREAD_TITLE_MAX} characters; an empty one gives the thread back its first message's`
	),
	async (c) => {
		const renamed = await (
			await roomFor()
		).renameThread({
			uid: c.get('admin').uid,
			root: c.req.param('root'),
			title: c.req.valid('json').title,
		})
		if (!renamed.ok) return c.json({ error: renamed.error }, renamed.status)
		return c.json(renamed.thread)
	}
)

api.put(
	'/crew/threads/:root/brief',
	json(
		BriefEditSchema,
		'Send any of { title, context, goal, finishedWhen, adminTodos, learnings }'
	),
	async (c) => {
		const edited = await (
			await roomFor()
		).editThreadBrief({
			root: c.req.param('root'),
			by: adminAuthor(c.get('admin').uid),
			edit: c.req.valid('json'),
		})
		if (!edited.ok) return c.json({ error: edited.error }, edited.status)
		return c.json(edited.thread)
	}
)

api.post('/crew/favours/:root/close', async (c) => {
	const closed = await (
		await roomFor()
	).closeFavour({ uid: c.get('admin').uid, root: c.req.param('root') })
	if (!closed.ok) return c.json({ error: closed.error }, closed.status)
	return c.json(closed.favour)
})

api.get('/crew/command', async (c) => {
	return c.json(await (await roomFor()).command())
})

api.post('/crew/meeting', async (c) => {
	const admin = c.get('admin')
	const started = await (
		await roomFor()
	).startMeeting({ uid: admin.uid, name: admin.name })
	if (!started) return c.json({ error: 'No weekly meeting is due' }, 409)
	await wake(started.wake, admin.name)
	return c.json(started.thread)
})

// The admin asking for this week's brief now, instead of at Sunday 04:00.
api.post('/crew/weekly/brief', async (c) => {
	await requestBrief({ requestedBy: c.get('admin').name })
	return c.json({ ok: true })
})

api.get('/crew/export', async (c) => {
	const at = new Date().toISOString()
	const text = await (await roomFor()).keepsakes(at)
	return c.body(text, 200, {
		'content-type': 'application/yaml; charset=utf-8',
		'content-disposition': `attachment; filename="ready-room-${at.slice(0, 10)}.yaml"`,
	})
})

// The settings page: everything the crew keeps, and a batch of deletes or
// moves that the room makes as one change.
api.get('/crew/kept', async (c) => c.json(await (await roomFor()).kept()))

api.post(
	'/crew/kept/delete',
	json(KeptDeleteSchema, `Send { items }, at most ${KEPT_BATCH_MAX}`),
	async (c) =>
		c.json(await (await roomFor()).deleteKept(c.req.valid('json').items))
)

api.post(
	'/crew/kept/move',
	json(
		KeptMoveSchema,
		`Send { items, to, kind? }, at most ${KEPT_BATCH_MAX} items`
	),
	async (c) => {
		const moved = await (await roomFor()).moveKept(c.req.valid('json'))
		return 'error' in moved ? c.json(moved, 400) : c.json(moved)
	}
)

api.get('/crew/knowledge', async (c) => {
	return c.json(await (await roomFor()).commonKnowledge())
})

api.post(
	'/crew/knowledge',
	json(z.object({ text: z.string().trim().min(1).max(500) }), 'Send { text }'),
	async (c) => {
		const id = await (
			await roomFor()
		).addCommonKnowledge(c.req.valid('json').text)
		return c.json({ id })
	}
)

api.delete(
	'/crew/knowledge/:id',
	numericId('No Common Knowledge entry with that id'),
	async (c) => {
		const ok = await (
			await roomFor()
		).forgetCommonKnowledge(c.req.valid('param').id)
		return ok
			? c.json({ ok })
			: c.json({ error: 'No Common Knowledge entry with that id' }, 404)
	}
)

api.patch(
	'/crew/knowledge/:id',
	numericId('No Common Knowledge entry with that id'),
	json(z.object({ text: z.string().trim().min(1).max(500) }), 'Send { text }'),
	async (c) => {
		const ok = await (
			await roomFor()
		).editCommonKnowledge(c.req.valid('param').id, c.req.valid('json').text)
		return ok
			? c.json({ ok })
			: c.json({ error: 'No Common Knowledge entry with that id' }, 404)
	}
)

api.get('/crew/rooms/:room/charter', roomParam, async (c) => {
	return c.json(await (await roomFor()).charter(c.req.valid('param').room))
})

// An entry the admin writes is kept at once.
api.post(
	'/crew/rooms/:room/charter',
	roomParam,
	json(
		z.object({
			kind: CharterEntrySchema.shape.kind.exclude(['rule']),
			text: z.string().trim().min(1).max(300),
		}),
		'Send { kind, text }'
	),
	async (c) => {
		const { kind, text } = c.req.valid('json')
		const id = await (
			await roomFor()
		).addCharter(c.req.valid('param').room, kind, text)
		return c.json({ id })
	}
)

api.post(
	'/crew/messages/:id/steps/:step',
	json(StepActionSchema, 'Send { action, note?, count? }'),
	async (c) => {
		const step = z.coerce.number().int().min(0).safeParse(c.req.param('step'))
		if (!step.success) return c.json({ error: 'No such step' }, 404)
		const result = await (
			await roomFor()
		).stepAction({
			messageId: c.req.param('id'),
			step: step.data,
			action: c.req.valid('json'),
			name: c.get('admin').name,
		})
		if (!result.ok) return c.json({ error: result.error }, result.status)
		if (result.report) {
			await deliver(
				result.report.agent,
				'crew.answer',
				result.report.body,
				undefined,
				result.report.run
			).catch(logFailedDelivery)
		}
		return c.json({ ok: true })
	}
)

api.get('/crew/sketches/:id', numericId('No such sketch'), async (c) => {
	const sketch = await (await roomFor()).sketch(c.req.valid('param').id)
	return sketch ? c.json(sketch) : c.json({ error: 'No such sketch' }, 404)
})

api.get('/crew/sketches/:id/image', numericId('No such sketch'), async (c) => {
	const shot = await (await roomFor()).sketchImage(c.req.valid('param').id)
	if (!shot) return c.json({ error: 'No such sketch' }, 404)
	return c.body(shot.image, 200, {
		'content-type': shot.mimeType,
		'cache-control': 'private, max-age=31536000, immutable',
	})
})

// The request body, or null when it is bigger than `max`. A body sent
// without a content-length is read before it can be measured.
async function readCapped(
	req: {
		header: (name: string) => string | undefined
		arrayBuffer: () => Promise<ArrayBuffer>
	},
	max: number
) {
	if (Number(req.header('content-length') ?? 0) > max) return null
	const bytes = await req.arrayBuffer()
	return bytes.byteLength > max ? null : bytes
}

// The body is the image itself, with its content type. A message then
// names it by the id this returns.
api.post('/crew/images', async (c) => {
	if (!c.req.header('content-type')?.startsWith('image/')) {
		return c.json({ error: 'Send the image as an image/* body' }, 400)
	}
	const bytes = await readCapped(c.req, MAX_UPLOAD_BYTES)
	if (!bytes) return c.json({ error: 'That image is too big to keep' }, 413)
	const info = imageInfo(new Uint8Array(bytes))
	if (!info) {
		return c.json({ error: 'Send a PNG, JPEG, WebP or GIF image' }, 400)
	}
	const image = await (
		await roomFor()
	).saveImage({
		kind: 'upload',
		author: adminAuthor(c.get('admin').uid),
		...info,
		bytes,
	})
	return c.json(image)
})

api.get('/crew/images/:id', numericId('No such image'), async (c) => {
	const image = await (await roomFor()).image(c.req.valid('param').id)
	if (!image) return c.json({ error: 'No such image' }, 404)
	return c.body(image.bytes, 200, {
		...imageHeaders(image.mimeType),
		'cache-control': 'private, max-age=31536000, immutable',
	})
})

// A signed link to one image, for a service that cannot send the admin's
// token, such as an image model fetching a reference image. worker/api.ts
// lets /api/public/ through without a token; the signature is the check.
api.get('/public/images/:id', numericId('No such image'), async (c) => {
	const { id } = c.req.valid('param')
	const valid = await verifyImageLink(c.env.IMAGE_URL_SECRET, {
		id,
		expires: c.req.query('expires'),
		sig: c.req.query('sig'),
	})
	if (!valid) return c.json({ error: 'This link is not valid' }, 403)
	const image = await (await roomFor()).image(id)
	if (!image) return c.json({ error: 'No such image' }, 404)
	return c.body(image.bytes, 200, {
		...imageHeaders(image.mimeType),
		// No shared cache may serve the image after the link expires.
		'cache-control': 'no-store',
	})
})

// GitHub's webhook for the issues and pull requests of every project's
// repositories (README, "GitHub's running log"). worker/api.ts lets /api/public/ through without a
// token; the X-Hub-Signature-256 HMAC is the check, so a Worker without
// GITHUB_WEBHOOK_SECRET refuses every delivery.
api.post('/public/github/webhook', async (c) => {
	const secret = c.env.GITHUB_WEBHOOK_SECRET
	if (!secret) {
		return c.json({ error: 'GITHUB_WEBHOOK_SECRET is not set' }, 503)
	}
	const body = await readCapped(c.req, MAX_WEBHOOK_BYTES)
	if (!body) return c.json({ error: 'Too large' }, 413)
	const signed = await verifyGithubSignature(
		secret,
		body,
		c.req.header('x-hub-signature-256')
	)
	if (!signed) return c.json({ error: 'Bad signature' }, 401)
	const delivery = c.req.header('x-github-delivery')
	if (!delivery || delivery.length > 100) {
		return c.json({ error: 'No X-GitHub-Delivery' }, 400)
	}
	let payload: unknown
	try {
		payload = JSON.parse(new TextDecoder().decode(body))
	} catch {
		return c.json({ error: 'The body is not JSON' }, 400)
	}
	if (c.req.header('x-github-event') === 'ping') return c.json({ ok: true })
	const room = await roomFor()
	const repos = await room.githubRepos()
	const result = githubWebhook(c.req.header('x-github-event'), payload, repos)
	if (result.kind === 'ping') return c.json({ ok: true })
	if (result.kind === 'ignore') return c.body(null, 204)
	const taken = await room.githubDelivery(delivery, result)
	// Parking is idempotent, so a duplicate delivery parks too: it is how a
	// redelivery retries a parking that failed.
	const closed = closedPullRequestOf(
		c.req.header('x-github-event'),
		payload,
		repos
	)
	if (closed) c.executionCtx.waitUntil(pullRequestClosed(room, closed))
	if (
		taken &&
		result.kind === 'deploy' &&
		result.deploy.outcome === 'deployed'
	) {
		c.executionCtx.waitUntil(seeDeployLive(room))
	}
	return c.json({ ok: true, duplicate: !taken })
})

// A build can report success a few seconds before its Worker serves the new
// version everywhere, so a miss is asked once more. After that, the hourly
// cron asks.
async function seeDeployLive(room: Awaited<ReturnType<typeof roomFor>>) {
	try {
		if (await room.checkLiveDeploys()) return
		await scheduler.wait(LIVE_RETRY_MS)
		await room.checkLiveDeploys()
	} catch (error) {
		console.error('Could not check the live version', error)
	}
}

// Browser checks of merged pull requests (README, "Checking a merged pull
// request").
api.get('/crew/verifications', async (c) => {
	return c.json(await (await roomFor()).verifications())
})

// "Verify this" on a merged pull request's line. The agent wakes for it
// within the hourly limit on wakes; past it, the request waits for its next
// run.
api.post(
	'/crew/verifications',
	json(VerifyRequestSchema, 'Send { project, repo, number }'),
	async (c) => {
		const admin = c.get('admin')
		const result = await (
			await roomFor()
		).requestVerification({ ...c.req.valid('json'), by: admin.name })
		if (!result.ok) return c.json({ error: result.error }, result.status)
		if (result.wake && result.verification) {
			await deliver(
				VERIFY_AGENT,
				'verify.request',
				`${admin.name} asked for a browser check of verification ${result.verification.id}, under "Merged and live" in your <crew-context>. Decide it now: plan_verification, or skip_verification with the reason.`
			).catch(logFailedDelivery)
		}
		return c.json({ verification: result.verification, woke: result.wake })
	}
)

// The room's copy of what is open on GitHub, for each project's room.
api.get('/crew/github', async (c) => {
	return c.json(await (await roomFor()).githubLog())
})

// An SVG's text. It can only be kept once it passes checkSvg, and the app
// shows it only through <img>; these headers are the layer that holds if
// someone opens the route itself: no script runs in a sandboxed document,
// and the browser saves the file instead of showing it.
api.get('/crew/svgs/:id', numericId('No such SVG'), async (c) => {
	const { id } = c.req.valid('param')
	const svg = await (await roomFor()).svg(id)
	if (!svg) return c.json({ error: 'No such SVG' }, 404)
	return c.body(svg.text, 200, {
		'content-type': 'image/svg+xml; charset=utf-8',
		'content-security-policy': SVG_POLICY,
		'content-disposition': `attachment; filename="svg-${id}.svg"`,
		'x-content-type-options': 'nosniff',
		'cache-control': 'private, max-age=31536000, immutable',
	})
})

api.get('/crew/painter-styles', async (c) => {
	return c.json(await (await roomFor()).painterStyles())
})

api.post(
	'/crew/painter-styles',
	json(PainterStyleInputSchema, 'Send { name, description, prompt, model }'),
	async (c) => {
		const saved = await (
			await roomFor()
		).savePainterStyle(null, c.req.valid('json'))
		return saved.ok
			? c.json({ id: saved.id })
			: c.json({ error: saved.error }, saved.status)
	}
)

api.put(
	'/crew/painter-styles/:id',
	numericId('No style with that id'),
	json(PainterStyleInputSchema, 'Send { name, description, prompt, model }'),
	async (c) => {
		const saved = await (
			await roomFor()
		).savePainterStyle(c.req.valid('param').id, c.req.valid('json'))
		return saved.ok
			? c.json({ id: saved.id })
			: c.json({ error: saved.error }, saved.status)
	}
)

api.delete(
	'/crew/painter-styles/:id',
	numericId('No style with that id'),
	async (c) => {
		const ok = await (
			await roomFor()
		).deletePainterStyle(c.req.valid('param').id)
		return ok ? c.json({ ok }) : c.json({ error: 'No style with that id' }, 404)
	}
)

api.get('/crew/documents', async (c) => {
	return c.json(await (await roomFor()).allDocuments())
})

api.get(
	'/crew/documents/:id',
	numericId('No document with that id'),
	async (c) => {
		const document = await (await roomFor()).document(c.req.valid('param').id)
		return document
			? c.json(document)
			: c.json({ error: 'No document with that id' }, 404)
	}
)

api.get(
	'/crew/documents/:id/revisions/:revision',
	numericId('No document with that id'),
	async (c) => {
		const revision = await (
			await roomFor()
		).revision(c.req.valid('param').id, Number(c.req.param('revision')))
		return revision
			? c.json(revision)
			: c.json({ error: 'No revision with that number' }, 404)
	}
)

// A save names the revision it started from, and answers 409 if the
// document has moved on. `restores` saves that older revision's text.
api.put(
	'/crew/documents/:id',
	numericId('No document with that id'),
	json(
		z.union([
			z.object({
				text: z.string().trim().min(1),
				summary: z.string().trim().max(140).default(''),
				baseRevision: z.number().int().min(0),
			}),
			z.object({
				restores: z.number().int().min(1),
				baseRevision: z.number().int().min(0),
			}),
		]),
		'Send { text, summary?, baseRevision } or { restores, baseRevision }'
	),
	async (c) => {
		const admin = c.get('admin')
		const room = await roomFor()
		const { id } = c.req.valid('param')
		const input = c.req.valid('json')
		let text: string
		let summary: string
		if ('restores' in input) {
			const old = await room.revision(id, input.restores)
			if (!old) return c.json({ error: 'No revision with that number' }, 404)
			text = old.text
			summary = restoreSummary(input.restores)
		} else {
			text = input.text
			summary = input.summary
		}
		const saved = await room.editDocument({
			id,
			text,
			summary,
			baseRevision: input.baseRevision,
			by: adminAuthor(admin.uid),
			byName: admin.name,
		})
		return saved.ok
			? c.json({ revision: saved.revision })
			: c.json({ error: saved.error }, saved.status)
	}
)

api.patch(
	'/crew/charter/:id',
	numericId('No charter entry with that id'),
	json(
		z.object({
			text: z.string().trim().min(1).max(300).optional(),
			status: z.enum(['kept', 'dropped']).optional(),
		}),
		'Send { text?, status? }'
	),
	async (c) => {
		const ok = await (
			await roomFor()
		).editCharter(c.req.valid('param').id, c.req.valid('json'))
		return ok
			? c.json({ ok })
			: c.json({ error: 'No charter entry with that id' }, 404)
	}
)

api.put(
	'/crew/weekly/timezone',
	json(
		z.object({ timezone: z.string().refine(isTimeZone) }),
		'Send an IANA time zone, like America/New_York'
	),
	async (c) => {
		await (await roomFor()).setTimezone(c.req.valid('json').timezone)
		return c.json({ ok: true })
	}
)

api.put(
	'/crew/weekly/cap',
	json(OpenWorkCapInputSchema, 'Send { cap }: a number from 1 to 20, or null'),
	async (c) => c.json(await (await roomFor()).setCap(c.req.valid('json').cap))
)

ritualRoutes(api)
handbookRoutes(api)

// The room's WebSocket, opened by useAgent. worker/api.ts has checked the
// admin.
api.get('/crew/live', async (c) => (await roomFor()).fetch(c.req.raw))

export default api

// The answer is already saved, so a dispatch that fails must not become a
// 500 that invites the admin to answer again.
function logFailedDelivery(error: unknown) {
	console.error('Could not deliver an answer to its agent', error)
}

function isTimeZone(timezone: string) {
	try {
		return !!new Intl.DateTimeFormat('en-US', {
			timeZone: timezone,
		}).resolvedOptions().timeZone
	} catch {
		return false
	}
}
