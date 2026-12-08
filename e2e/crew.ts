import type {
	CrewMessageType,
	ThreadType,
	RoomEvent,
	RoomKey,
	RoomSnapshotType,
	AgentRoomType,
	ThreadsType,
	RunType,
	SharedPlaceType,
} from '../shared/crew'

export const PORT = Number(process.env.CREW_E2E_PORT ?? 5199)
export const ORIGIN = `http://localhost:${PORT}`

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
export const faux = (tool: string, args: Record<string, unknown>) =>
	`faux ${tool} ${JSON.stringify(args)}`

// A thread with `agent` in its own room, from the compose bar.
export const startThread = (agent: RoomKey, body: string) =>
	startThreadIn(`room:${agent}`, agent, { from: 'compose' }, body)

export const startThreadIn = (
	place: string,
	agent: RoomKey,
	start: { from: 'compose' } | { from: 'message'; messageId: string },
	body = ''
) => api<ThreadType>('/crew/threads', { place, agent, start, body })

export const closeThread = (root: string) =>
	api<ThreadType>(`/crew/threads/${root}/close`, {})

export const postInShared = (
	place: SharedPlaceType,
	agent: RoomKey,
	body: string
) =>
	api<CrewMessageType>('/crew/messages', {
		place,
		body,
		routing: { kind: 'route', agents: [agent], by: 'you' },
	})

// The admin writing in an agent's own room.
export const postInRoom = (agent: RoomKey, body: string) =>
	api<CrewMessageType>(`/crew/rooms/${agent}/messages`, { body })

export const answer = (messageId: string, actionId: string) =>
	api<{ ok: true }>(`/crew/messages/${messageId}/answer`, { actionId })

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
		close: () => socket.close(),
	}
}

export const markSeen = (place: string) =>
	api<{ ok: true }>('/crew/seen', { place })
