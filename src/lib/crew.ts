import { useEffect, useRef } from 'react'
import { useAgent } from 'agents/react'
import { z } from 'zod'
import {
	queryOptions,
	useMutation,
	useQueries,
	useQuery,
	useQueryClient,
	type QueryClient,
} from '@tanstack/react-query'
import {
	CharterEntrySchema,
	isSharedPlace,
	projectOfPlace,
	READY_ROOM,
	type SharedPlaceType,
	CommandSchema,
	CommonKnowledgeSchema,
	CrewMessageSchema,
	FavourSchema,
	ThreadSchema,
	threadPlace,
	type ThreadStartType,
	type FavourType,
	type ThreadType,
	type WrapUpChoicesType,
	type ThreadsType,
	type BriefEditType,
	type MessagePlaceType,
	MessagePlaceSchema,
	DocumentSchema,
	DocumentSummarySchema,
	GithubLogSchema,
	MessageImageSchema,
	PainterStyleSchema,
	placeOf,
	RevisionTextSchema,
	roomOfPlace,
	isThreadPlace,
	RoomSnapshotSchema,
	type RoomSnapshotType,
	AgentRoomSchema,
	ThreadsSchema,
	RunSchema,
	waitsOnAdmin,
	WorkspaceSchema,
	type CrewKey,
	type CrewMessageType,
	type DocumentSummaryType,
	type GithubDraftType,
	type MessageImageType,
	type PainterStyleInputType,
	type CharterEntryType,
	type CharterKeyType,
	type RoomKey,
	type PlaceType,
	type RoomEvent,
	type RoomStateType,
	type RoutingType,
	type RunType,
	type StepActionInputType,
} from '../../shared/crew'
import type { SettleInputType } from '../../shared/pull-request-items'
import { isWeeklyCard, olderThan } from '../../shared/weekly'
import { toastError } from '@/components/ui/sonner'
import { adminFetch, adminRequest } from './api'
import { focusQuery } from './focus'
import { standardsQuery } from './standards'
import { dataReadersQuery } from './project-data'
import { parkedQuery, ritualsQuery } from './rituals'
import { uploadOnce } from './images'
import { verificationsQuery } from './verify'

// Each agent's avatar colour, by key. A planned agent shows grey until it
// starts (see AgentAvatar).
export const crewTints: Record<CrewKey, string> = {
	'command-1': 'bg-tint-wheat',
	'command-2': 'bg-tint-sea',
	'product-1': 'bg-tint-sky',
	'product-2': 'bg-tint-lilac',
	'library-1': 'bg-tint-coral',
	'learnership-1': 'bg-tint-moss',
}

// Every shared room's snapshot carries the room's synced state, so a caller
// that only wants the state takes the Ready Room's.
export const roomQuery = (place: SharedPlaceType = READY_ROOM) =>
	queryOptions({
		queryKey: ['crew', 'room', place],
		queryFn: async () =>
			RoomSnapshotSchema.parse(
				await adminFetch(`crew/room?place=${encodeURIComponent(place)}`)
			),
		// The live socket keeps this current.
		staleTime: Infinity,
	})

export const workspaceQuery = (agent: CrewKey) =>
	queryOptions({
		queryKey: ['crew', 'workspace', agent],
		queryFn: async () =>
			WorkspaceSchema.parse(await adminFetch(`crew/agents/${agent}`)),
		staleTime: Infinity,
	})

// The agent's streamed reply in progress, in the place it will be saved:
// its room's timeline or a thread's. Only the live socket fills it.
type LiveReply = { messageId: string; text: string } | null
const liveReplyKey = (agent: CrewKey, place: MessagePlaceType) =>
	['crew', 'live-reply', agent, place] as const
const liveReplyQuery = (agent: CrewKey, place: MessagePlaceType) =>
	queryOptions<LiveReply>({
		queryKey: liveReplyKey(agent, place),
		queryFn: () => null,
		staleTime: Infinity,
	})
export const useLiveReply = (agent: CrewKey, place: MessagePlaceType) =>
	useQuery(liveReplyQuery(agent, place)).data ?? null

// Each of `agents`' reply in progress in `place`, for those that have one.
export const useLiveReplies = (
	agents: ReadonlyArray<CrewKey>,
	place: MessagePlaceType
) =>
	useQueries({
		queries: agents.map((agent) => liveReplyQuery(agent, place)),
		combine: (results) =>
			results.flatMap((result) => (result.data ? [result.data] : [])),
	})

// The steps of each agent's last few runs. The live socket keeps them
// current.
export const runsQuery = () =>
	queryOptions({
		queryKey: ['crew', 'runs'],
		queryFn: async () =>
			z.array(RunSchema).parse(await adminFetch('crew/runs')),
		staleTime: Infinity,
	})

const upsertRun = (runs: Array<RunType>, run: RunType) => {
	const index = runs.findIndex((r) => r.id === run.id)
	return index === -1 ? [...runs, run] : runs.with(index, run)
}

// One subject's room. The live socket keeps it current.
export const agentRoomQuery = (room: RoomKey) =>
	queryOptions({
		queryKey: ['crew', 'agent-room', room],
		queryFn: async () =>
			AgentRoomSchema.parse(await adminFetch(`crew/rooms/${room}`)),
		staleTime: Infinity,
	})

// Threads too old for the list that a link opened, by their first message.
// Each fetch of the list asks for them, so a refetch keeps them listed.
const openedThreads = new Set<string>()

// The threads list (ThreadsSchema). The live socket keeps it current.
export const threadsQuery = () =>
	queryOptions({
		queryKey: ['crew', 'threads'],
		queryFn: async () =>
			ThreadsSchema.parse(
				await adminFetch(
					openedThreads.size
						? `crew/threads?opened=${[...openedThreads].map(encodeURIComponent).join(',')}`
						: 'crew/threads'
				)
			),
		staleTime: Infinity,
	})

// Lists a thread a link opened, when it is too old for the list. The server
// lists a recent thread the same whether it is asked for or not.
export async function ensureThreadListed(
	queryClient: QueryClient,
	root: string
) {
	const listed = queryClient.getQueryData(threadsQuery().queryKey)
	if (
		openedThreads.has(root) ||
		listed?.threads.some((thread) => thread.root.id === root)
	) {
		await queryClient.ensureQueryData(threadsQuery())
		return
	}
	openedThreads.add(root)
	// The server reads the first 50.
	if (openedThreads.size > 50) {
		openedThreads.delete(openedThreads.values().next().value!)
	}
	// A fetch already going was asked without this thread.
	await queryClient.cancelQueries({ queryKey: threadsQuery().queryKey })
	await queryClient.fetchQuery({ ...threadsQuery(), staleTime: 0 })
}

// The weekly meeting. The live socket keeps it current.
export const commandQuery = () =>
	queryOptions({
		queryKey: ['crew', 'command'],
		queryFn: async () => CommandSchema.parse(await adminFetch('crew/command')),
		staleTime: Infinity,
	})

// How many briefs and reports older than this one still wait on the admin,
// for a brief or a report that waits itself; 0 for any other card.
export function useOlderBriefs(message: CrewMessageType) {
	const weekly = isWeeklyCard(message.card?.kind) && !message.answer
	const { data } = useQuery({ ...commandQuery(), enabled: weekly })
	const { data: room } = useQuery({ ...roomQuery(), enabled: weekly })
	if (!weekly || !data || !room) return 0
	const before = olderThan(message.at, room.weekly.briefAt)
	return data.waitingBriefs.filter((brief) => brief.at < before).length
}

const charterPath = (key: CharterKeyType) => {
	const project = projectOfPlace(key)
	return project ? `projects/${project}/charter` : `crew/rooms/${key}/charter`
}

// What an agent's room knows about the admin, or a project's rules. The
// live socket keeps it current.
export const charterQuery = (key: CharterKeyType) =>
	queryOptions({
		queryKey: ['crew', 'charter', key],
		queryFn: async () =>
			z.array(CharterEntrySchema).parse(await adminFetch(charterPath(key))),
		staleTime: Infinity,
	})

// Every room's documents, without their text. One query for all of them,
// because a `doc:` link in a message names a document in any room. The live
// socket keeps this and the two document queries below current.
export const documentsQuery = () =>
	queryOptions({
		queryKey: ['crew', 'documents'],
		queryFn: async () =>
			z.array(DocumentSummarySchema).parse(await adminFetch('crew/documents')),
		staleTime: Infinity,
	})

export const documentQuery = (id: number) =>
	queryOptions({
		queryKey: ['crew', 'document', id],
		queryFn: async () =>
			DocumentSchema.parse(await adminFetch(`crew/documents/${id}`)),
		staleTime: Infinity,
	})

// A sketch never changes. Its picture comes as a blob, because the request
// needs the admin's token, which an <img src> cannot send.
export const sketchQuery = (id: number) =>
	queryOptions({
		queryKey: ['crew', 'sketch', id],
		queryFn: async () =>
			SketchSourceSchema.parse(await adminFetch(`crew/sketches/${id}`)),
		staleTime: Infinity,
	})

export const sketchImageQuery = (id: number) =>
	queryOptions({
		queryKey: ['crew', 'sketch', id, 'image'],
		queryFn: async () => {
			const blob = await (
				await adminRequest(`crew/sketches/${id}/image`)
			).blob()
			return cachedPicture(blob)
		},
		staleTime: Infinity,
	})

// An image never changes, and comes as a blob for the same reason a
// sketch's picture does.
export const imageQuery = (id: number) =>
	queryOptions({
		queryKey: ['crew', 'image', id],
		queryFn: async () => {
			const blob = await (await adminRequest(`crew/images/${id}`)).blob()
			return cachedPicture(blob)
		},
		staleTime: Infinity,
	})

// Each cached picture owns its object URL, which `revokePictureUrls`
// revokes when the cache drops the entry. Two entries never share a URL,
// even for the same blob.
const cachedPicture = (blob: Blob) => ({
	blob,
	url: URL.createObjectURL(blob),
})

const isPictureKey = (key: ReadonlyArray<unknown>) =>
	key[0] === 'crew' &&
	(key[1] === 'image' || (key[1] === 'sketch' && key[3] === 'image'))

export const revokePictureUrls = (queryClient: QueryClient) =>
	queryClient.getQueryCache().subscribe((event) => {
		if (event.type !== 'removed') return
		if (!isPictureKey(event.query.queryKey as ReadonlyArray<unknown>)) return
		const data = event.query.state.data as { url: string } | undefined
		if (data) URL.revokeObjectURL(data.url)
	})

const seedImage = (queryClient: QueryClient, id: number, blob: Blob) => {
	const { queryKey } = imageQuery(id)
	if (!queryClient.getQueryData(queryKey)) {
		queryClient.setQueryData(queryKey, cachedPicture(blob))
	}
}

// An image in the composer, scaled down and ready to upload.
export type DraftImage = {
	key: string
	blob: Blob
	url: string
	width: number
	height: number
}

const imageUploads = uploadOnce(async (blob) =>
	MessageImageSchema.parse(
		await adminFetch('crew/images', { method: 'POST', body: blob })
	)
)

// The images go up first; the message then names them by id. Each one's
// cached picture is the blob already in the browser, so the timeline does
// not download it again.
async function sendWithImages<T>(
	queryClient: QueryClient,
	images: Array<DraftImage>,
	send: (ids: Array<number>) => Promise<T>
): Promise<T> {
	const stored = await Promise.all(
		images.map(async (image) => {
			const { id } = await imageUploads.upload(image)
			seedImage(queryClient, id, image.blob)
			return id
		})
	)
	const sent = await send(stored)
	imageUploads.forget(images.map((image) => image.key))
	return sent
}

// Negative ids never reach the server: they name a pending message's
// images in the image cache until the server's message replaces it.
let nextPendingImage = -1
const pendingImages = (queryClient: QueryClient, images: Array<DraftImage>) =>
	images.map((image): MessageImageType => {
		const id = nextPendingImage--
		seedImage(queryClient, id, image.blob)
		return { id, width: image.width, height: image.height }
	})

const SketchSourceSchema = z.object({
	label: z.string(),
	idea: z.string(),
	html: z.string(),
	frame: z.enum(['phone', 'desktop']),
})

// What is open on GitHub, and what closed lately, as the room keeps it. The
// live socket keeps this current.
export const githubLogQuery = () =>
	queryOptions({
		queryKey: ['crew', 'github'],
		queryFn: async () => GithubLogSchema.parse(await adminFetch('crew/github')),
		staleTime: Infinity,
	})

// The painter's styles. The live socket keeps this current.
export const painterStylesQuery = () =>
	queryOptions({
		queryKey: ['crew', 'painter-styles'],
		queryFn: async () =>
			z
				.array(PainterStyleSchema)
				.parse(await adminFetch('crew/painter-styles')),
		staleTime: Infinity,
	})

// Saves a new style when `id` is null. Its new example images upload first.
export function useSavePainterStyle() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: number | null
			style: Omit<PainterStyleInputType, 'examples'>
			examples: Array<number>
			newExamples: Array<DraftImage>
		}) =>
			sendWithImages(queryClient, input.newExamples, (uploaded) => {
				const json = {
					...input.style,
					examples: [...input.examples, ...uploaded],
				}
				return input.id === null
					? adminFetch('crew/painter-styles', { method: 'POST', json })
					: adminFetch(`crew/painter-styles/${input.id}`, {
							method: 'PUT',
							json,
						})
			}),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: painterStylesQuery().queryKey,
			}),
	})
}

export function useDeletePainterStyle() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (id: number) =>
			adminFetch(`crew/painter-styles/${id}`, { method: 'DELETE' }),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: painterStylesQuery().queryKey,
			}),
	})
}

// An SVG never changes. The app shows it only through <img> from a data:
// URL, never a blob: URL: a blob: URL has the app's origin, so opening one
// in a tab would run any script the SVG held there. downloadSvg saves it.
export const svgQuery = (id: number) =>
	queryOptions({
		queryKey: ['crew', 'svg', id],
		queryFn: async () => {
			const text = await (await adminRequest(`crew/svgs/${id}`)).text()
			return {
				text,
				src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`,
			}
		},
		staleTime: Infinity,
	})

// Typed application/octet-stream, so the browser saves the SVG rather than
// shows it.
export function downloadSvg(text: string, fileName: string) {
	const url = URL.createObjectURL(
		new Blob([text], { type: 'application/octet-stream' })
	)
	const link = document.createElement('a')
	link.href = url
	link.download = fileName
	link.click()
	// Some browsers fail a download whose URL is revoked before it starts.
	setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

// A saved revision never changes.
export const revisionQuery = (id: number, revision: number) =>
	queryOptions({
		queryKey: ['crew', 'revision', id, revision],
		queryFn: async () =>
			RevisionTextSchema.parse(
				await adminFetch(`crew/documents/${id}/revisions/${revision}`)
			),
		staleTime: Infinity,
	})

// Refused with the server's message when the document has a newer revision
// than `baseRevision`.
export function useSaveDocument(document: DocumentSummaryType) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (
			input:
				| { text: string; summary: string; baseRevision: number }
				| { restores: number; baseRevision: number }
		) =>
			adminFetch(`crew/documents/${document.id}`, {
				method: 'PUT',
				json: input,
			}),
		onSuccess: () => documentChanged(queryClient, document),
	})
}

const documentChanged = (queryClient: QueryClient, document: { id: number }) =>
	Promise.all([
		queryClient.invalidateQueries({ queryKey: documentsQuery().queryKey }),
		queryClient.invalidateQueries({
			queryKey: documentQuery(document.id).queryKey,
		}),
	])

// What every agent knows about the admin. The live socket keeps it current.
export const commonKnowledgeQuery = () =>
	queryOptions({
		queryKey: ['crew', 'knowledge'],
		queryFn: async () =>
			z.array(CommonKnowledgeSchema).parse(await adminFetch('crew/knowledge')),
		staleTime: Infinity,
	})

// The socket tells other tabs; this tab refetches itself, since the socket
// may not be connected yet.
export function useAddCommonKnowledge() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (text: string) =>
			adminFetch('crew/knowledge', { method: 'POST', json: { text } }),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: commonKnowledgeQuery().queryKey,
			}),
	})
}

export function useForgetCommonKnowledge() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (id: number) =>
			adminFetch(`crew/knowledge/${id}`, { method: 'DELETE' }),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: commonKnowledgeQuery().queryKey,
			}),
	})
}

export function useEditCommonKnowledge() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { id: number; text: string }) =>
			adminFetch(`crew/knowledge/${input.id}`, {
				method: 'PATCH',
				json: { text: input.text },
			}),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: commonKnowledgeQuery().queryKey,
			}),
	})
}

// A change the admin makes to one agent's workspace, which
// reloads that workspace once the room has it.
function useWorkspaceChange<TInput>(
	agent: CrewKey,
	send: (input: TInput) => Promise<unknown>
) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: send,
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: workspaceQuery(agent).queryKey,
			}),
	})
}

export const useEditMemory = (agent: CrewKey) =>
	useWorkspaceChange(agent, (input: { id: number; text: string }) =>
		adminFetch(`crew/agents/${agent}/memory/${input.id}`, {
			method: 'PATCH',
			json: { text: input.text },
		})
	)

export const useForgetMemory = (agent: CrewKey) =>
	useWorkspaceChange(agent, (id: number) =>
		adminFetch(`crew/agents/${agent}/memory/${id}`, { method: 'DELETE' })
	)

export const useAddMemory = (agent: CrewKey) =>
	useWorkspaceChange(agent, (text: string) =>
		adminFetch(`crew/agents/${agent}/memory`, {
			method: 'POST',
			json: { text },
		})
	)

export const useAddTodo = (agent: CrewKey) =>
	useWorkspaceChange(agent, (text: string) =>
		adminFetch(`crew/agents/${agent}/todos`, {
			method: 'POST',
			json: { text },
		})
	)

export const useEditTodo = (agent: CrewKey) =>
	useWorkspaceChange(
		agent,
		(input: { id: number; text?: string; done?: boolean }) =>
			adminFetch(`crew/agents/${agent}/todos/${input.id}`, {
				method: 'PATCH',
				json: { text: input.text, done: input.done },
			})
	)

export const useDeleteTodo = (agent: CrewKey) =>
	useWorkspaceChange(agent, (id: number) =>
		adminFetch(`crew/agents/${agent}/todos/${id}`, { method: 'DELETE' })
	)

export const useEditOpenItem = (agent: CrewKey) =>
	useWorkspaceChange(agent, (input: { id: number; title: string }) =>
		adminFetch(`crew/agents/${agent}/open-items/${input.id}`, {
			method: 'PATCH',
			json: { title: input.title },
		})
	)

export const useCloseOpenItem = (agent: CrewKey) =>
	useWorkspaceChange(agent, (id: number) =>
		adminFetch(`crew/agents/${agent}/open-items/${id}`, { method: 'DELETE' })
	)

export function useAddCharter(key: CharterKeyType) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { kind?: CharterEntryType['kind']; text: string }) =>
			adminFetch(charterPath(key), { method: 'POST', json: input }),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: charterQuery(key).queryKey }),
	})
}

export function useEditCharter() {
	return useMutation({
		mutationFn: (input: {
			id: number
			text?: string
			status?: 'kept' | 'dropped'
		}) =>
			adminFetch(`crew/charter/${input.id}`, {
				method: 'PATCH',
				json: { text: input.text, status: input.status },
			}),
	})
}

export function useRequestBrief() {
	return useMutation({
		mutationFn: () => adminFetch('crew/weekly/brief', { method: 'POST' }),
	})
}

export function useSetCap() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (cap: number | null) =>
			CommandSchema.parse(
				await adminFetch('crew/weekly/cap', { method: 'PUT', json: { cap } })
			),
		onSuccess: (command) =>
			queryClient.setQueryData(commandQuery().queryKey, command),
	})
}

export function useSetTimezone() {
	return useMutation({
		mutationFn: (timezone: string) =>
			adminFetch('crew/weekly/timezone', {
				method: 'PUT',
				json: { timezone },
			}),
	})
}

const upsert = (messages: Array<CrewMessageType>, message: CrewMessageType) => {
	const index = messages.findIndex((m) => m.id === message.id)
	return index === -1 ? [...messages, message] : messages.with(index, message)
}

type Timeline = { messages: Array<CrewMessageType>; seenAt: string | null }

// Changes the cached timeline a place belongs to, if it is cached.
function updateTimeline(
	queryClient: QueryClient,
	place: PlaceType,
	change: (timeline: Timeline) => Partial<Timeline>
) {
	const room = roomOfPlace(place)
	if (room) {
		queryClient.setQueryData(agentRoomQuery(room).queryKey, (cached) =>
			cached ? { ...cached, ...change(cached) } : cached
		)
	} else if (isSharedPlace(place)) {
		queryClient.setQueryData(roomQuery(place).queryKey, (shared) =>
			shared ? { ...shared, ...change(shared) } : shared
		)
	}
}

// Messages that left a room's timeline for a thread.
export function moveMessages(
	queryClient: QueryClient,
	event: Extract<RoomEvent, { type: 'moved' }>
) {
	const ids = new Set(event.messages.map((message) => message.id))
	updateTimeline(queryClient, event.from, (timeline) => ({
		messages: timeline.messages.filter((message) => !ids.has(message.id)),
	}))
	for (const message of event.messages) upsertMessage(queryClient, message)
}

// A message joins its room's timeline, or its thread's replies.
const upsertMessage = (queryClient: QueryClient, message: CrewMessageType) =>
	changeMessages(queryClient, message, (messages) => upsert(messages, message))

function changeMessages(
	queryClient: QueryClient,
	message: Pick<CrewMessageType, 'place' | 'parent'>,
	change: (messages: Array<CrewMessageType>) => Array<CrewMessageType>
) {
	if (!isThreadPlace(message.place)) {
		updateTimeline(queryClient, message.place, (timeline) => ({
			messages: change(timeline.messages),
		}))
	} else if (message.parent) {
		changeReplies(queryClient, message.parent, change)
	}
}

function changeReplies(
	queryClient: QueryClient,
	root: string,
	change: (replies: Array<CrewMessageType>) => Array<CrewMessageType>
) {
	queryClient.setQueryData(threadsQuery().queryKey, (cached) =>
		cached
			? {
					...cached,
					replies: {
						...cached.replies,
						[root]: change(cached.replies[root] ?? []),
					},
				}
			: cached
	)
}

const PENDING_PREFIX = 'pending:'

// The admin's message as its timeline shows it until the server answers.
export const isPendingMessage = (message: CrewMessageType) =>
	message.id.startsWith(PENDING_PREFIX)

// No routing: the timeline offers to correct a routed message, and this one
// has not been routed yet.
const pendingMessage = (
	author: string,
	place: MessagePlaceType,
	body: string,
	images: Array<MessageImageType>,
	parent: string | null = null
): CrewMessageType => ({
	id: `${PENDING_PREFIX}${crypto.randomUUID()}`,
	at: new Date().toISOString(),
	author,
	authorName: 'You',
	body,
	images,
	routing: null,
	card: null,
	answer: null,
	place,
	corrected: null,
	receipt: false,
	parent,
	github: null,
	wokenBy: null,
	pick: null,
})

// A message someone else wrote after the admin last opened its timeline.
export const isNewFor = (
	message: CrewMessageType,
	seenAt: string | null,
	myAuthor: string
) => !!seenAt && message.at > seenAt && message.author !== myAuthor

// The pending message shows at once, and one cache write swaps it for the
// server's row, or drops it when the send fails. The server stores a message
// where it was posted, so the row lands in the pending message's timeline,
// or in its thread's replies.
const postHandlers = <TInput>(
	queryClient: QueryClient,
	toPending: (input: TInput) => CrewMessageType
) => {
	const swap = (
		pending: CrewMessageType,
		message: CrewMessageType | undefined
	) =>
		changeMessages(queryClient, pending, (messages) => {
			const rest = messages.filter((m) => m.id !== pending.id)
			return message ? upsert(rest, message) : rest
		})
	return {
		onMutate: (input: TInput) => {
			const pending = toPending(input)
			upsertMessage(queryClient, pending)
			return pending
		},
		onSettled: (
			message: CrewMessageType | undefined,
			_error: Error | null,
			_input: TInput,
			pending: CrewMessageType | undefined
		) => {
			if (pending) swap(pending, message)
		},
	}
}

// `myAuthor` is the admin's own author key, so the timeline draws the
// pending message as theirs.
export function usePostToRoom(place: SharedPlaceType, myAuthor: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			body: string
			images: Array<DraftImage>
			routing: RoutingType | null
		}) =>
			sendWithImages(queryClient, input.images, async (images) =>
				CrewMessageSchema.parse(
					await adminFetch('crew/messages', {
						method: 'POST',
						json: { place, body: input.body, images, routing: input.routing },
					})
				)
			),
		...postHandlers(queryClient, (input) =>
			pendingMessage(
				myAuthor,
				place,
				input.body,
				pendingImages(queryClient, input.images)
			)
		),
	})
}

export function usePostToThread(room: RoomKey, myAuthor: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { body: string; images: Array<DraftImage> }) =>
			sendWithImages(queryClient, input.images, async (images) =>
				CrewMessageSchema.parse(
					await adminFetch(`crew/rooms/${room}/messages`, {
						method: 'POST',
						json: { body: input.body, images },
					})
				)
			),
		...postHandlers(queryClient, (input) =>
			pendingMessage(
				myAuthor,
				placeOf(room),
				input.body,
				pendingImages(queryClient, input.images)
			)
		),
	})
}

// The meeting is a thread in the coach's room, which comes back for
// the app to open.
export function useStartMeeting() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async () =>
			ThreadSchema.parse(await adminFetch('crew/meeting', { method: 'POST' })),
		onSuccess: (thread) => {
			upsertThread(queryClient, thread)
			queryClient.setQueryData(commandQuery().queryKey, (command) =>
				command
					? {
							...command,
							meetingStartedAt: command.meetingStartedAt ?? thread.at,
							meetingThread: thread.root.id,
						}
					: command
			)
		},
	})
}

export function useCorrectRouting() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { messageId: string; routing: RoutingType }) =>
			CrewMessageSchema.parse(
				await adminFetch(`crew/messages/${input.messageId}/correct`, {
					method: 'POST',
					json: { routing: input.routing },
				})
			),
		onSuccess: (message) => upsertMessage(queryClient, message),
	})
}

// The admin likes one of the answers agents posted side by side to
// `messageId`, their own message, or takes the pick back (`answer` null).
export function usePickAnswer() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			messageId: string
			answer: string | null
			why?: string
		}) =>
			CrewMessageSchema.parse(
				await adminFetch(
					`crew/messages/${input.messageId}/pick`,
					input.answer
						? { method: 'PUT', json: { answer: input.answer, why: input.why } }
						: { method: 'DELETE' }
				)
			),
		onSuccess: (message) => upsertMessage(queryClient, message),
	})
}

// Files a "github" card's draft, as the admin edited it. The socket brings
// the answered card back, and the note as the admin's own message.
export function useFileDraft() {
	return useMutation({
		mutationFn: async (input: {
			messageId: string
			draft: GithubDraftType
			note?: string
		}) =>
			z.object({ url: z.string() }).parse(
				await adminFetch(`crew/messages/${input.messageId}/file`, {
					method: 'POST',
					json: { draft: input.draft, note: input.note },
				})
			),
	})
}

// The element id of a message in a timeline, to scroll to it.
export const messageElementId = (id: string) => `message-${id}`

// A favour's reply shows under its note, once the chip is open.
const MessagePlaceResponse = z.object({
	place: MessagePlaceSchema,
	favour: z.string().optional(),
})

export const fetchMessagePlace = async (id: string) =>
	MessagePlaceResponse.parse(
		await adminFetch(`crew/messages/${encodeURIComponent(id)}/place`)
	)

// Whether a favour's chip is open, kept in the cache so a `msg:` link to a
// reply in it can open it.
const favourOpenKey = (root: string) => ['crew', 'favour-open', root] as const

export function useFavourOpen(root: string, initial: boolean) {
	const queryClient = useQueryClient()
	const { data: open = initial } = useQuery({
		queryKey: favourOpenKey(root),
		queryFn: () => initial,
		enabled: false,
		staleTime: Infinity,
	})
	return [
		open,
		(next: boolean) => queryClient.setQueryData(favourOpenKey(root), next),
	] as const
}

export const openFavour = (queryClient: QueryClient, root: string) =>
	queryClient.setQueryData(favourOpenKey(root), true)

// Approves, redoes or expands one step of a flow card. The socket brings
// the card back with the step changed.
export function useStepAction() {
	return useMutation({
		mutationFn: (input: {
			messageId: string
			step: number
			action: StepActionInputType
		}) =>
			adminFetch(`crew/messages/${input.messageId}/steps/${input.step}`, {
				method: 'POST',
				json: input.action,
			}),
	})
}

export function useAnswerCard() {
	return useMutation({
		mutationFn: (input: {
			messageId: string
			actionId: string
			feedback?: string
			older?: boolean
			wrapUp?: WrapUpChoicesType
		}) =>
			adminFetch(`crew/messages/${input.messageId}/answer`, {
				method: 'POST',
				json: {
					actionId: input.actionId,
					feedback: input.feedback,
					older: input.older,
					wrapUp: input.wrapUp,
				},
			}),
	})
}

// On leaving, the cached seenAt moves too, which clears the sidebar's unread
// count. On arrival it must not: the page reads the old value to draw its
// "New since" line.
export async function markSeen(
	queryClient: QueryClient,
	place: MessagePlaceType,
	leaving: boolean
) {
	try {
		await adminFetch('crew/seen', { method: 'POST', json: { place } })
	} catch (error) {
		console.error('Could not mark this timeline seen', error)
		return
	}
	if (!leaving || isThreadPlace(place)) return
	const seenAt = new Date().toISOString()
	updateTimeline(queryClient, place, () => ({ seenAt }))
}

// ---- Threads -------------------------------------------------------------

function changeList(
	queryClient: QueryClient,
	change: (cached: ThreadsType) => Partial<ThreadsType>
) {
	queryClient.setQueryData(threadsQuery().queryKey, (cached) =>
		cached ? { ...cached, ...change(cached) } : cached
	)
}

type Listed = { root: { id: string }; seenAt: string | null }

// A thread or favour that started, moved or closed. Its seenAt is the
// reader's own, which a pushed one does not carry.
function upsertByRoot<T extends Listed>(list: Array<T>, item: T): Array<T> {
	const index = list.findIndex((one) => one.root.id === item.root.id)
	if (index === -1) return [item, ...list]
	return list.with(index, {
		...item,
		seenAt: list[index].seenAt ?? item.seenAt,
	})
}

function seenIn<T extends Listed>(
	list: Array<T>,
	root: string,
	seenAt: string
) {
	const index = list.findIndex((one) => one.root.id === root)
	return index === -1 ? list : list.with(index, { ...list[index], seenAt })
}

function upsertThread(queryClient: QueryClient, thread: ThreadType) {
	changeList(queryClient, (cached) => ({
		threads: upsertByRoot(cached.threads, thread),
	}))
}

function upsertFavour(queryClient: QueryClient, favour: FavourType) {
	changeList(queryClient, (cached) => ({
		favours: upsertByRoot(cached.favours, favour),
	}))
}

// The thread or favour open in front of the admin counts as read in this
// browser, without telling the server each time a reply arrives.
function threadSeenHere(queryClient: QueryClient, root: string) {
	const seenAt = new Date().toISOString()
	changeList(queryClient, (cached) => ({
		threads: seenIn(cached.threads, root, seenAt),
		favours: seenIn(cached.favours, root, seenAt),
	}))
}

// While a thread is open, it counts as read: on the server when it opens
// and closes, and in this browser as each reply arrives.
export function useThreadSeen(root: string, replies: number) {
	const queryClient = useQueryClient()
	useEffect(() => {
		void markSeen(queryClient, threadPlace(root), false)
		return () => {
			void markSeen(queryClient, threadPlace(root), true)
			threadSeenHere(queryClient, root)
		}
	}, [queryClient, root])
	useEffect(() => {
		if (replies) threadSeenHere(queryClient, root)
	}, [queryClient, root, replies])
}

// The admin starts a thread in any room. The new thread comes back, for the
// app to open it.
export function useStartThread() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: {
			place: PlaceType
			start: ThreadStartType
			body: string
			images: Array<DraftImage>
		}) =>
			sendWithImages(queryClient, input.images, async (images) =>
				ThreadSchema.parse(
					await adminFetch('crew/threads', {
						method: 'POST',
						json: { ...input, images },
					})
				)
			),
		onSuccess: (thread) => {
			upsertThread(queryClient, thread)
			changeReplies(queryClient, thread.root.id, (replies) => replies)
		},
	})
}

// The admin writes in a thread. The message shows at once, as in a room,
// since the server answers only once the agent has been woken.
export function usePostInThread(root: string, myAuthor: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: {
			body: string
			images: Array<DraftImage>
			// The admin's pick from CLEF's chip, in a shared room's thread.
			routing?: RoutingType | null
		}) =>
			sendWithImages(queryClient, input.images, async (images) =>
				CrewMessageSchema.parse(
					await adminFetch(`crew/threads/${root}/messages`, {
						method: 'POST',
						json: {
							body: input.body,
							images,
							routing: input.routing ?? null,
						},
					})
				)
			),
		...postHandlers(queryClient, (input) =>
			pendingMessage(
				myAuthor,
				threadPlace(root),
				input.body,
				pendingImages(queryClient, input.images),
				root
			)
		),
	})
}

export function useCloseThread() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (root: string) =>
			ThreadSchema.parse(
				await adminFetch(`crew/threads/${root}/close`, { method: 'POST' })
			),
		onSuccess: (thread) => upsertThread(queryClient, thread),
		onError: (error) => toastError(error.message),
	})
}

export function useSettleItem() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async ({
			root,
			...input
		}: SettleInputType & { root: string }) =>
			ThreadSchema.parse(
				await adminFetch(`crew/threads/${root}/settle`, {
					method: 'POST',
					json: input,
				})
			),
		onSuccess: (thread) => upsertThread(queryClient, thread),
		onError: (error) => toastError(error.message),
	})
}

export function useReopenThread() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (root: string) =>
			ThreadSchema.parse(
				await adminFetch(`crew/threads/${root}/reopen`, { method: 'POST' })
			),
		onSuccess: (thread) => upsertThread(queryClient, thread),
		onError: (error) => toastError(error.message),
	})
}

export function useRenameThread() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { root: string; title: string }) =>
			ThreadSchema.parse(
				await adminFetch(`crew/threads/${input.root}/title`, {
					method: 'PUT',
					json: { title: input.title },
				})
			),
		onSuccess: (thread) => upsertThread(queryClient, thread),
		onError: (error) => toastError(error.message),
	})
}

export function useEditThreadBrief() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { root: string; edit: BriefEditType }) =>
			ThreadSchema.parse(
				await adminFetch(`crew/threads/${input.root}/brief`, {
					method: 'PUT',
					json: input.edit,
				})
			),
		onSuccess: (thread) => upsertThread(queryClient, thread),
		onError: (error) => toastError(error.message),
	})
}

export function useCloseFavour() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (root: string) =>
			FavourSchema.parse(
				await adminFetch(`crew/favours/${root}/close`, { method: 'POST' })
			),
		onSuccess: (favour) => upsertFavour(queryClient, favour),
		onError: (error) => toastError(error.message),
	})
}

// The favour each note asked, by the note's id. Kept per favours list, which
// a reply arriving leaves as it is, so a selector returns the same map.
const favoursByList = new WeakMap<
	Array<FavourType>,
	ReadonlyMap<string, FavourType>
>()
export function favoursByRoot(data: ThreadsType) {
	let byRoot = favoursByList.get(data.favours)
	if (!byRoot) {
		byRoot = new Map(data.favours.map((favour) => [favour.root.id, favour]))
		favoursByList.set(data.favours, byRoot)
	}
	return byRoot
}

// Cards in a thread that wait on the admin's answer.
export const threadCardsWaiting = (replies: Array<CrewMessageType>) =>
	replies.filter(waitsOnAdmin).length

// Replies in a thread or a favour someone else wrote since the admin last
// read it.
export const threadUnread = (
	thread: Pick<ThreadType, 'seenAt'>,
	replies: Array<CrewMessageType>,
	myAuthor: string
) =>
	replies.filter(
		(reply) =>
			!reply.receipt &&
			reply.author !== myAuthor &&
			(!thread.seenAt || reply.at > thread.seenAt)
	).length

// Follows the crew room for as long as the admin layout is mounted.
// useAgent owns the socket and reconnects it; the room's synced state
// carries agent statuses, and its messages carry room events.
export function useCrewLive() {
	const queryClient = useQueryClient()
	const opened = useRef(false)
	useAgent<RoomStateType>({
		agent: 'crew-room',
		basePath: 'api/crew/live',
		onOpen: () => {
			// Anything posted while the socket was down arrives in a fresh
			// snapshot.
			if (opened.current) {
				for (const queryKey of [
					['crew', 'room'],
					['crew', 'agent-room'],
					threadsQuery().queryKey,
					commandQuery().queryKey,
					['crew', 'charter'],
					focusQuery().queryKey,
					standardsQuery().queryKey,
					dataReadersQuery().queryKey,
					['crew', 'workspace'],
					['crew', 'documents'],
					['crew', 'document'],
					['crew', 'handbook'],
					['crew', 'kept'],
					painterStylesQuery().queryKey,
					githubLogQuery().queryKey,
					verificationsQuery().queryKey,
					runsQuery().queryKey,
					ritualsQuery().queryKey,
					parkedQuery().queryKey,
				]) {
					void queryClient.invalidateQueries({ queryKey })
				}
			}
			opened.current = true
			// The room sends any reply still in progress as the socket opens;
			// one that ended while the socket was down is in the fresh snapshot.
			queryClient.setQueriesData({ queryKey: ['crew', 'live-reply'] }, null)
		},
		onStateUpdate: (state) => {
			queryClient.setQueriesData<RoomSnapshotType>(
				{ queryKey: ['crew', 'room'] },
				(room) => (room ? { ...room, ...state } : room)
			)
		},
		onMessage: ({ data }: MessageEvent) => {
			const event = JSON.parse(String(data)) as RoomEvent
			if (event.type === 'message') upsertMessage(queryClient, event.message)
			if (event.type === 'thread') upsertThread(queryClient, event.thread)
			if (event.type === 'favour') upsertFavour(queryClient, event.favour)
			if (event.type === 'moved') moveMessages(queryClient, event)
			if (event.type === 'common-knowledge') {
				void queryClient.invalidateQueries({
					queryKey: commonKnowledgeQuery().queryKey,
				})
			}
			if (event.type === 'document') void documentChanged(queryClient, event)
			if (event.type === 'handbook') {
				void queryClient.invalidateQueries({ queryKey: ['crew', 'handbook'] })
			}
			if (event.type === 'charter') {
				void queryClient.invalidateQueries({
					queryKey: charterQuery(event.room).queryKey,
				})
			}
			if (event.type === 'focus') {
				void queryClient.invalidateQueries({
					queryKey: focusQuery().queryKey,
				})
			}
			if (event.type === 'standards') {
				void queryClient.invalidateQueries({
					queryKey: standardsQuery().queryKey,
				})
			}
			if (event.type === 'project-data') {
				void queryClient.invalidateQueries({
					queryKey: dataReadersQuery().queryKey,
				})
			}
			if (event.type === 'painter-styles') {
				void queryClient.invalidateQueries({
					queryKey: painterStylesQuery().queryKey,
				})
			}
			if (event.type === 'github') {
				void queryClient.invalidateQueries({
					queryKey: githubLogQuery().queryKey,
				})
			}
			if (event.type === 'verification') {
				void queryClient.invalidateQueries({
					queryKey: verificationsQuery().queryKey,
				})
			}
			if (event.type === 'rituals') {
				void queryClient.invalidateQueries({
					queryKey: ritualsQuery().queryKey,
				})
			}
			if (event.type === 'parked') {
				void queryClient.invalidateQueries({
					queryKey: parkedQuery().queryKey,
				})
			}
			if (event.type === 'command') {
				void queryClient.invalidateQueries({
					queryKey: commandQuery().queryKey,
				})
			}
			if (event.type === 'run') {
				// Before the first fetch returns there is nothing to update, and the
				// fetch may predate this event.
				if (queryClient.getQueryData(runsQuery().queryKey)) {
					queryClient.setQueryData(runsQuery().queryKey, (runs) =>
						runs ? upsertRun(runs, event.run) : runs
					)
				} else {
					void queryClient.invalidateQueries({
						queryKey: runsQuery().queryKey,
					})
				}
			}
			if (event.type === 'delta') {
				const { messageId, text } = event
				queryClient.setQueryData(
					liveReplyKey(event.agent, event.place),
					(live: LiveReply | undefined): LiveReply =>
						text !== null
							? { messageId, text }
							: live?.messageId === messageId
								? null
								: (live ?? null)
				)
			}
			if (event.type === 'workspace') {
				void queryClient.invalidateQueries({
					queryKey: workspaceQuery(event.agent).queryKey,
				})
			}
			if (
				event.type === 'workspace' ||
				event.type === 'charter' ||
				event.type === 'common-knowledge'
			) {
				void queryClient.invalidateQueries({ queryKey: ['crew', 'kept'] })
			}
		},
	})
}

export const isWorking = (status: { state: string } | undefined) =>
	status?.state === 'working'

// Which of an agent's Flue conversations a room's timeline shows: a shared
// room its own, and an agent's own room every other one except those of the
// threads in it (`threads`, by root), which each thread shows, and its
// favours, whose progress shows under their notes.
export const conversationShownIn = (
	place: SharedPlaceType | null,
	threads: ReadonlyArray<string> = []
) => {
	const elsewhere = new Set(threads.map((root) => `thread:${root}`))
	return (conversation: string) =>
		place
			? conversation === `shared:${place}`
			: !conversation.startsWith('shared:') &&
				!conversation.startsWith('favour:') &&
				!elsewhere.has(conversation)
}

export const threadConversation = (root: string) => (conversation: string) =>
	conversation === `thread:${root}`

export const favourConversation = (root: string) => (conversation: string) =>
	conversation === `favour:${root}`

// The agent's own room with its threads, for its entry under Direct
// messages and its profile.
export const inOwnRoom = (conversation: string) =>
	!conversation.startsWith('shared:')

const NO_STATUSES: RoomStateType['statuses'] = {}

// Every agent's status, which the live socket keeps current. Structural
// sharing keeps it the same object until a status changes.
export function useStatuses() {
	const { data } = useQuery({
		...roomQuery(),
		select: (room) => room.statuses,
	})
	return data ?? NO_STATUSES
}

// Working, or sent something no run has read yet, in the conversation a
// room shows. A status saved before rooms had conversations of their own
// does not say where.
export const isWorkingIn = (
	status:
		| { state: string; in?: Array<string>; queued?: Array<string> }
		| undefined,
	shown: (conversation: string) => boolean
) =>
	(isWorking(status) && (!status?.in || status.in.some(shown))) ||
	!!status?.queued?.some(shown)
