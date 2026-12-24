import { createHmac, randomUUID } from 'node:crypto'
import type {
	BriefEditType,
	CrewMessageType,
	ThreadType,
	RoomEvent,
	RoomKey,
	RoomSnapshotType,
	RoomStateType,
	AgentRoomType,
	ThreadsType,
	RunType,
	PlaceType,
	SharedPlaceType,
	CharterEntryType,
	WorkspaceType,
	WrapUpChoicesType,
} from '../shared/crew'
import type { OutcomeChoiceType } from '../shared/item-outcomes'
import type { ParkedItemType } from '../shared/rituals'

export const PORT = Number(process.env.CREW_E2E_PORT ?? 5199)
export const ORIGIN = `http://localhost:${PORT}`

// The scripted-model server's GITHUB_WEBHOOK_SECRET (vite.config.ts), which
// no deployed Worker has.
export const FAUX_WEBHOOK_SECRET = 'faux-webhook-secret'

// A delivery of GitHub's webhook, signed as GitHub signs it.
export async function postWebhook(event: string, payload: unknown) {
	const body = JSON.stringify(payload)
	const signature = createHmac('sha256', FAUX_WEBHOOK_SECRET)
		.update(body)
		.digest('hex')
	const response = await fetch(`${ORIGIN}/api/public/github/webhook`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'x-github-event': event,
			'x-github-delivery': randomUUID(),
			'x-hub-signature-256': `sha256=${signature}`,
		},
		body,
	})
	return response.status
}

// The response's status and body, for a request that may be refused.
export async function request(
	path: string,
	init: { method?: string; body?: unknown } = {}
) {
	const response = await fetch(
		`${ORIGIN}/api${path}`,
		init.body === undefined && !init.method
			? {}
			: {
					method: init.method ?? 'POST',
					headers: { 'content-type': 'application/json' },
					body: init.body === undefined ? undefined : JSON.stringify(init.body),
				}
	)
	return { status: response.status, text: await response.text() }
}

async function api<T>(path: string, body?: unknown): Promise<T> {
	const { status, text } = await request(path, { body })
	if (status >= 400) throw new Error(`${path}: ${status} ${text}`)
	return JSON.parse(text) as T
}

// A line the scripted model turns into a call to `tool` (worker/faux-model.ts).
// Its @ are escaped, so an @mention for the agent to write does not route
// the message that carries it.
export const faux = (tool: string, args: Record<string, unknown>) =>
	`faux ${tool} ${JSON.stringify(args).replaceAll('@', '\\u0040')}`

// The admin's pick from CLEF's chip, for the agents `to`. With none, CLEF
// decides, which on the dev server leaves the message in the room.
const routeTo = (to: Array<RoomKey>) =>
	to.length ? { kind: 'route', agents: to, by: 'you' } : null

// A thread with `agent` in its own room, from the compose bar.
export const startThread = (agent: RoomKey, body: string) =>
	api<ThreadType>('/crew/threads', {
		place: `room:${agent}`,
		start: { from: 'compose' },
		body,
	})

// A thread in any room. In a shared room its first message, if any, goes
// to `to`.
export const startThreadIn = (
	place: PlaceType,
	start: { from: 'compose' } | { from: 'message'; messageId: string },
	body = '',
	to: Array<RoomKey> = []
) =>
	api<ThreadType>('/crew/threads', {
		place,
		start,
		body,
		routing: routeTo(to),
	})

// The admin writing in a thread. In a shared room's, it goes to `to`.
export const postInThread = (
	root: string,
	body: string,
	to: Array<RoomKey> = []
) =>
	api<CrewMessageType>(`/crew/threads/${root}/messages`, {
		body,
		routing: routeTo(to),
	})

export const correct = (messageId: string, to: Array<RoomKey>) =>
	api<CrewMessageType>(`/crew/messages/${messageId}/correct`, {
		routing: routeTo(to),
	})

export const closeThread = (root: string) =>
	api<ThreadType>(`/crew/threads/${root}/close`, {})

export const renameThread = (root: string, title: string) =>
	request(`/crew/threads/${root}/title`, { method: 'PUT', body: { title } })

export const editBrief = (root: string, edit: BriefEditType) =>
	request(`/crew/threads/${root}/brief`, { method: 'PUT', body: edit })

export const postInShared = (
	place: SharedPlaceType,
	agent: RoomKey,
	body: string
) =>
	api<CrewMessageType>('/crew/messages', {
		place,
		body,
		routing: routeTo([agent]),
	})

// The admin writing in a shared room, where CLEF decides who hears it.
export const sayInShared = (place: SharedPlaceType, body: string) =>
	api<CrewMessageType>('/crew/messages', { place, body, routing: null })

// The admin writing in an agent's own room.
export const postInRoom = (agent: RoomKey, body: string) =>
	api<CrewMessageType>(`/crew/rooms/${agent}/messages`, { body })

export const answer = (
	messageId: string,
	actionId: string,
	wrapUp?: WrapUpChoicesType
) =>
	api<{ ok: true }>(`/crew/messages/${messageId}/answer`, { actionId, wrapUp })

export const reopenThread = (root: string) =>
	request(`/crew/threads/${root}/reopen`, { method: 'POST' })

// What closed pull requests left, and the admin's outcomes for it.
export const parked = async () =>
	(await api<{ items: Array<ParkedItemType> }>('/crew/parked')).items

export const settle = (ids: Array<number>, choice: OutcomeChoiceType) =>
	request('/crew/parked/settle', { body: { ids, ...choice } })

export const putBack = (ids: Array<number>) =>
	request('/crew/parked/put-back', { body: { ids } })

export const workspace = (agent: RoomKey) =>
	api<WorkspaceType>(`/crew/agents/${agent}`)

export const projectCharter = (project: string) =>
	api<Array<CharterEntryType>>(`/projects/${project}/charter`)

export const roomCharter = (room: RoomKey) =>
	api<Array<CharterEntryType>>(`/crew/rooms/${room}/charter`)

export const agentRoom = (room: RoomKey) =>
	api<AgentRoomType>(`/crew/rooms/${room}`)

export const threads = () => api<ThreadsType>('/crew/threads')

export const sharedRoom = (place: SharedPlaceType) =>
	api<RoomSnapshotType>(`/crew/room?place=${encodeURIComponent(place)}`)

export const runs = () => api<Array<RunType>>('/crew/runs')

// An agent's run settles in its own time, so a test waits for what it made.
// When it waits in vain, the runs that failed are the likely reason.
export async function eventually<T>(
	read: () =>
		| T
		| null
		| undefined
		| false
		| Promise<T | null | undefined | false>,
	timeout = 20_000
): Promise<T> {
	const until = Date.now() + timeout
	for (;;) {
		const value = await read()
		if (value) return value
		if (Date.now() > until) {
			const failed = (await runs())
				.filter((run) => run.error)
				.map((run) => `${run.agent} in ${run.conversation}: ${run.error}`)
			throw new Error(
				failed.length
					? `Timed out waiting. Runs that failed:\n${failed.join('\n')}`
					: 'Timed out waiting, and no run failed'
			)
		}
		await new Promise((resolve) => setTimeout(resolve, 250))
	}
}

// Everything the room sends on its socket from now on: its events, and its
// synced state as `cf_agent_state`.
export async function listen() {
	const events: Array<RoomEvent | { type: string; state?: unknown }> = []
	const socket = new WebSocket(`ws://localhost:${PORT}/api/crew/live`)
	socket.addEventListener('message', (event) => {
		events.push(JSON.parse(String(event.data)) as (typeof events)[number])
	})
	await new Promise((resolve, reject) => {
		socket.addEventListener('open', resolve)
		socket.addEventListener('error', reject)
	})
	return {
		events,
		// The events about one message, oldest first.
		about: (id: string) =>
			events.filter(
				(event): event is Extract<RoomEvent, { message: CrewMessageType }> =>
					'message' in event &&
					typeof event.message === 'object' &&
					event.message?.id === id
			),
		// An agent's status each time the room synced its state, oldest first.
		statuses: (agent: RoomKey) =>
			events.flatMap((event) =>
				event.type === 'cf_agent_state' && 'state' in event
					? [(event.state as RoomStateType).statuses[agent]]
					: []
			),
		close: () => socket.close(),
	}
}

export const markSeen = (place: string) =>
	api<{ ok: true }>('/crew/seen', { place })

// The favour asked of `helper`, once it is there: from the thread `asked`,
// or with a note that begins with `asked`.
export const favourAsked = (helper: RoomKey, asked: string) =>
	eventually(async () =>
		(await threads()).favours.find(
			(favour) =>
				favour.helper === helper &&
				(favour.root.parent === asked || favour.root.body.startsWith(asked))
		)
	)

export const closeFavour = (root: string) =>
	request(`/crew/favours/${root}/close`, { body: {} })
