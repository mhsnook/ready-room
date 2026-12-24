import {
	AgentRunError,
	dispatch,
	init,
	observe,
	type Agent,
} from '@flue/runtime'
import { getAgentByName } from 'agents'
import { env } from 'cloudflare:workers'
import {
	isCrewKey,
	isSharedPlace,
	projectOfPlace,
	READY_ROOM,
	roomOfPlace,
	type CrewKey,
} from '../shared/crew'
import {
	CONVERSATION,
	ROOM,
	type CardReport,
	type CrewRoom,
	type Wake,
} from '../worker/crew/room'
import {
	conversationData,
	MENTION_SIGNAL,
	MAIN_RUN,
	placeOfRun,
	rootOfRun,
	wakeRun,
	type ConversationData,
	type RunKey,
} from '../worker/crew/runs'
import { stepChange } from '../worker/crew/steps'
import { Command1 } from './agents/command-1'
import { Command2 } from './agents/command-2'
import { Product1 } from './agents/product-1'
import { Product2 } from './agents/product-2'

export const roomFor = () =>
	getAgentByName(env.CREW_ROOM as DurableObjectNamespace<CrewRoom>, ROOM)

// The crew members that run. A function, not a constant: agent modules
// import this file, and the agent they export is not initialised yet while
// this module evaluates.
const crewAgents = (): Partial<Record<CrewKey, Agent>> => ({
	'command-1': Command1,
	'command-2': Command2,
	'product-1': Product1,
	'product-2': Product2,
})

// Each thread and each favour has a conversation of its own, so its work
// stays out of the agent's running memory. Its first dispatch creates it
// with this, as initialData, which the agent reads with useInitialData for
// good.
// A triage run has a conversation of its own, one per batch, with no tool
// that reaches a room or GitHub (useCrewMember). It triages one project's
// items; a triage conversation from before projects has no `project`.
export type { ConversationData }
export const triageConversation = (project: string, at: Date) =>
	`triage:${project}:${at.toISOString()}`
// The conversations whose runs the room logs: an agent's main one, its
// shared rooms', its threads' and its favours', not a triage run's.
const logged = (conversation: string) =>
	conversation === CONVERSATION ||
	placeOfRun(conversation) !== null ||
	rootOfRun(conversation) !== null

// One stub for each conversation, not each isolate: getAgentByName
// initialises the room on every call, and one agent's conversations are
// Durable Objects of one class, which can share an isolate, where a stub one
// of them made cannot be used by another. A failed call drops the stub, in
// case it broke. Each conversation's events go to the room one at a time, in
// the order Flue emitted them, so a submission's close always lands after
// its steps.
const recorders = new Map<
	string,
	{ room: ReturnType<typeof roomFor> | null; queue: Promise<void> }
>()
const record = (
	instance: string,
	send: (room: Awaited<ReturnType<typeof roomFor>>) => Promise<unknown>
) => {
	const recorder = recorders.get(instance) ?? {
		room: null,
		queue: Promise.resolve(),
	}
	recorders.set(instance, recorder)
	recorder.queue = recorder.queue
		.then(async () => send(await (recorder.room ??= roomFor())))
		.then(
			() => undefined,
			(error: unknown) => {
				recorder.room = null
				console.error('Could not record a run event', error)
			}
		)
}

// A favour's conversation ends with it, so a conversation's recorder goes
// once nothing more is queued after a settlement.
function forgetWhenQuiet(instance: string) {
	const recorder = recorders.get(instance)
	if (!recorder) return
	const queue = recorder.queue
	void queue.then(() => {
		if (recorders.get(instance)?.queue === queue) recorders.delete(instance)
	})
}

observe((event) => {
	const conversation = event.instanceId
	if (!conversation) return
	if (!logged(conversation)) return
	// Each agent's Flue identity is its crew key.
	const agent = event.agentName
	if (!agent || !isCrewKey(agent)) return
	if (event.type === 'submission_running') {
		const key = { agent, conversation, submission: event.submissionId }
		record(`${agent}/${conversation}`, (room) =>
			room.startRun(key, event.timestamp)
		)
		return
	}
	if (event.type === 'submission_settled') {
		const key = { agent, conversation, submission: event.submissionId }
		const instance = `${agent}/${conversation}`
		record(instance, async (room) =>
			wake(
				await room.settleRun(key, event.outcome, event.error?.message ?? null),
				agent
			)
		)
		forgetWhenQuiet(instance)
		return
	}
	const change = stepChange(event)
	const submission = event.submissionId
	if (!change || !submission) return
	record(`${agent}/${conversation}`, (room) =>
		room.recordStep({ agent, conversation, submission }, change)
	)
})

// Delivers messages to the agents CLEF or an @mention woke. The message is
// already in its timeline, so a dispatch that fails is logged, not thrown.
// A <shared-room-message> came from a shared room, and a <room-message>
// from the agent's own room.
export async function wake(wakes: Array<Wake>, from: string) {
	await Promise.all(
		wakes.map((one) => {
			const { agent, body, messageId, place, thread } = one
			const type = one.favour
				? one.favour.to === 'asker'
					? 'favour.reply'
					: one.messageId === one.favour.root
						? 'favour.note'
						: 'favour.message'
				: one.opensThread
					? 'thread.start'
					: thread
						? MENTION_SIGNAL
						: roomOfPlace(place)
							? 'room.message'
							: 'shared-room.message'
			const attributes = {
				from,
				messageId,
				...(isSharedPlace(place)
					? { room: projectOfPlace(place) ?? READY_ROOM }
					: {}),
				...(thread ? { thread: thread.root } : {}),
				...(one.favour ? { favour: one.favour.root } : {}),
			}
			const run = wakeRun(one)
			const delivery = one.userTurn
				? deliverDm(agent, messageId, body, run, one.shared)
				: deliver(agent, type, body, attributes, run, one.shared)
			return delivery.catch(async (error: unknown) => {
				console.error(`Could not wake ${agent}`, error)
				if (one.favour) {
					const room = await roomFor()
					await wake(
						await room.favourWakeFailed(one.favour.root, one.favour.to),
						from
					)
				}
			})
		})
	)
}

// Starts a feedback triage run on one project's `items`, which the Worker
// read from the project's endpoint for this run alone.
export async function startTriage(
	agent: CrewKey,
	at: Date,
	project: { key: string; about: string },
	items: Array<unknown>
) {
	const target = crewAgents()[agent]
	if (!target) return
	await dispatch(target, {
		id: triageConversation(project.key, at),
		initialData: {
			triage: true,
			project: project.key,
		} satisfies ConversationData,
		message: {
			kind: 'signal',
			type: 'feedback.triage',
			tagName: 'feedback-triage',
			body: `${project.about} Triage each of these ${items.length} feedback items with triage_feedback.\n\n${JSON.stringify(items, null, 1)}`,
		},
	})
}

// One signal to an agent's running memory. `type` "shared-room.message"
// arrives as a <shared-room-message> tag.
export async function deliver(
	agent: CrewKey,
	type: string,
	body: string,
	attributes?: Record<string, string>,
	// The conversation that hears it: the agent's main one, a shared room's,
	// or a thread's. A new one is created with where it is.
	run: RunKey = MAIN_RUN,
	shared = false
) {
	const target = crewAgents()[agent]
	if (!target) return
	const room = await roomFor()
	await room.queueInput({ agent, run })
	await dispatchQueued(room, agent, run, target, shared, {
		kind: 'signal',
		type,
		tagName: type.replace('.', '-'),
		body,
		attributes,
	})
}

// Tells an agent what became of its card. That is already saved, so a
// delivery that fails must not throw: a 500 would invite the admin to answer
// again. A favour that waited on the card ends its helper's turn.
export async function deliverReport(report: CardReport) {
	const { agent, body, run } = report
	await deliver(agent, 'crew.answer', body, undefined, run)
		.catch(async (error: unknown) => {
			logFailedReport(error)
			const room = await roomFor()
			await wake(await room.favourReportFailed(report), agent)
		})
		.catch(logFailedReport)
}

const logFailedReport = (error: unknown) =>
	console.error('Could not deliver an answer to its agent', error)

// The room counts the input as queued until a run reads it, so one that
// never reaches the agent is taken back.
async function dispatchQueued(
	room: Awaited<ReturnType<typeof roomFor>>,
	agent: CrewKey,
	run: RunKey,
	target: Parameters<typeof dispatch>[0],
	shared: boolean,
	message: Parameters<typeof dispatch>[1]['message']
) {
	const initialData = conversationData(run, { shared })
	try {
		return await dispatch(target, {
			id: run,
			...(initialData ? { initialData } : {}),
			message,
		})
	} catch (error) {
		await room.dropInput({ agent, run })
		throw error
	}
}

// The admin's message in an agent's own room, or in a thread there, with
// streamed replies on: a user turn in that conversation, whose reply the
// room follows and saves.
export async function deliverDm(
	agent: CrewKey,
	messageId: string,
	body: string,
	run: RunKey = MAIN_RUN,
	shared = false
) {
	const target = crewAgents()[agent]
	if (!target) return
	const room = await roomFor()
	await room.queueDm({ agent, messageId, run })
	const receipt = await dispatchQueued(room, agent, run, target, shared, {
		kind: 'user',
		body,
	})
	await room.trackDm({
		agent,
		messageId,
		submission: receipt.submissionId,
		run,
	})
}

// Follows one submission in one of an agent's conversations until it
// settles. A failed or aborted run resolves; only a read that could not
// happen throws.
export async function readDm(
	agent: CrewKey,
	submission: string,
	onEvent: (chunk: unknown) => void,
	run: RunKey = MAIN_RUN
) {
	const target = crewAgents()[agent]
	if (!target) throw new Error(`${agent} does not run`)
	try {
		await init(target, { id: run }).read(submission, { onEvent })
	} catch (error) {
		if (!(error instanceof AgentRunError)) throw error
	}
}
