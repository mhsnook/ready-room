import { defineTool, type ToolStep } from '@flue/runtime'
import * as v from 'valibot'
import {
	crewKeys,
	displayName,
	documentHref,
	resolveHandle,
	handleOf,
	placeOf,
	isSharedPlace,
	projectOfPlace,
	projectPlace,
	READY_ROOM,
	roomKeys,
	BRIEF_ITEMS_MAX,
	BRIEF_LINE_MAX,
	BRIEF_TEXT_MAX,
	LEFTOVER_MAX,
	THREAD_TITLE_MAX,
	roomOf,
	type ActionType,
	type CardType,
	type CrewKey,
	type CrewMessageType,
	type PlaceType,
} from '../../shared/crew'
import { listPrompt, outcomesOf } from '../../shared/thread-lists'
import type { Wake } from '../../worker/crew/room'
import {
	favourOfRun,
	placeOfRun,
	threadOfRun,
	type RunKey,
} from '../../worker/crew/runs'
import { toBase64 } from '../../worker/images'
import { roomFor, wake } from '../crew'
import { proposeOutcomesTool } from './rituals'
import {
	answerFromAttached,
	assertBlocks,
	brought,
	cardsHere,
	Options,
	Text,
	toActions,
} from './posting'

const Id = v.pipe(v.number(), v.integer())

type Written = { message: CrewMessageType; wake: Array<Wake> }

const defaultActions: Record<
	'decide' | 'know' | 'escalate',
	Array<ActionType>
> = {
	decide: [
		{ id: 'yes', label: 'Yes' },
		{ id: 'no', label: 'No' },
	],
	know: [],
	escalate: [
		{ id: 'will-look', label: "I'll look into it" },
		{ id: 'not-now', label: 'Not now' },
	],
}

const SharedRoom = v.pipe(v.string(), v.trim(), v.maxLength(40))

// "ready", or a project's key, as an agent names a shared room. A project
// that is gone has no room to post in.
async function sharedPlace(room: string) {
	if (room === READY_ROOM) return READY_ROOM
	const place = projectPlace(room)
	const rooms = await (await roomFor()).sharedRooms()
	if (
		!isSharedPlace(place) ||
		!rooms.some((shared) => shared.place === place)
	) {
		throw new Error(
			`No shared room "${room}". Give "ready" or a project's key: ${rooms
				.flatMap((shared) => projectOfPlace(shared.place) ?? [])
				.join(', ')}.`
		)
	}
	return place
}

const BriefLine = v.pipe(Text, v.maxLength(BRIEF_LINE_MAX))
const BriefChecklist = v.pipe(
	v.array(v.object({ text: BriefLine, done: v.optional(v.boolean(), false) })),
	v.maxLength(BRIEF_ITEMS_MAX)
)
// An empty one clears it.
const Clearable = (max: number) =>
	v.pipe(v.string(), v.trim(), v.maxLength(max))

// The tools every crew member has: talking in the shared rooms and in its
// own room, bringing the admin cards, asking favours, and keeping its
// workspace. In a thread's or a favour's own run, post_to_room posts there.
export function crewTools(
	agent: CrewKey,
	run: RunKey,
	// `messageId` is the message that woke the run, for take_to_thread.
	options: { seesImages: boolean; messageId?: string | null }
) {
	const messageId = options.messageId ?? null
	const thread = threadOfRun(run)
	const favour = favourOfRun(run)
	const shared = placeOfRun(run)
	const name = displayName(agent)
	const ownRoom = roomOf(agent)
	const place = placeOf(ownRoom)
	const here = cardsHere(run)

	// Writes a message, then wakes whoever it reaches, as durable steps, so a
	// retried run neither posts twice nor wakes twice. A refusal is thrown to
	// the model.
	async function writeAndWake<W extends Written>(
		step: ToolStep,
		body: string,
		write: () => Promise<W | { ok: false; error: string }>
	) {
		assertBlocks(body)
		const written = await step.do('post', write)
		if ('error' in written) throw new Error(written.error)
		await step.do('wake', () => wake(written.wake, name).then(() => true))
		return written
	}

	async function postAndWake(
		step: ToolStep,
		input: {
			body: string
			card: CardType | null
			place: PlaceType
		}
	) {
		const { message, wake: wakes } = await writeAndWake(
			step,
			input.body,
			async () => (await roomFor()).postFromAgent({ agent, run, ...input })
		)
		return {
			messageId: message.id,
			woke: wakes.map((w) => displayName(w.agent)),
		}
	}

	const postToCrew = defineTool({
		name: 'post_to_shared_room',
		description:
			'Post a message in a shared room, where the admin and the other agents read it: `room` is "ready" for the Ready Room, or a project\'s key for that project\'s room. Answer a <shared-room-message> with its own `room`; when it woke others too, answer only your own part. Write @Name to address a crew member. Add `options` (2 or 3 short button labels, such as "Hide it" and "Show me") only when you need the admin to choose; their answer comes back to you.',
		input: v.object({
			room: SharedRoom,
			body: Text,
			options: v.optional(Options),
		}),
		durable: true,
		async run({ data, step }) {
			const card = data.options
				? {
						kind: 'question' as const,
						title: null,
						actions: toActions(data.options),
						ref: null,
					}
				: null
			return {
				output: await postAndWake(step, {
					body: data.body,
					card,
					place: await sharedPlace(data.room),
				}),
			}
		},
	})

	const postToRoom = defineTool({
		name: 'post_to_room',
		description: favour
			? 'Answer this favour. post_to_room and reply_to_favour both answer it.'
			: thread
				? 'Post a message in this thread.'
				: 'Post a message in your own room, where the admin talks with you alone. Answer a <room-message> here.',
		input: v.object({ body: Text }),
		durable: true,
		async run({ data, step }) {
			if (favour || thread) {
				const { message, wake: wakes } = await writeAndWake(
					step,
					data.body,
					async () =>
						favour
							? (await roomFor()).postInFavour({
									agent,
									root: favour,
									body: data.body,
									close: false,
									run,
								})
							: (await roomFor()).replyInThread({
									agent,
									root: thread!,
									body: data.body,
									run,
								})
				)
				return {
					output: {
						messageId: message.id,
						woke: wakes.map((w) => displayName(w.agent)),
					},
				}
			}
			return {
				output: await postAndWake(step, { body: data.body, card: null, place }),
			}
		},
	})

	const takeToThread = defineTool({
		name: 'take_to_thread',
		description:
			"Take a message in this shared room to a thread of your own, which hangs off the message in this room, and carry on there in the thread's own conversation. Use it when the admin asks you to, or when the request plainly needs a long back-and-forth of its own. `messageId` defaults to the message that woke you; `body` is your first message in the thread, a line on what the work is. The room shows the thread under the message, so post nothing more about it here.",
		input: v.object({
			messageId: v.optional(v.pipe(Text, v.maxLength(40))),
			body: v.pipe(Text, v.maxLength(2000)),
		}),
		durable: true,
		async run({ data, step }) {
			const { root } = await writeAndWake<Written & { root: string }>(
				step,
				data.body,
				async () =>
					(await roomFor()).takeToThread({
						agent,
						messageId: data.messageId ?? messageId,
						body: data.body,
						run,
					})
			)
			return { output: { thread: root } }
		},
	})

	const editThreadBrief = defineTool({
		name: 'edit_thread_brief',
		description: `Edit this thread's brief, which you and the admin keep in <crew-context>: what the thread is for, and when it is finished. Give only the parts you change. Each list you give replaces that list whole, so give the items you keep too. An empty context or goal clears it. The thread shows a line for each change, so edit the brief when it has changed, not every run.
- title: give the thread a short title, only while it has none.
- goal: what the thread is for, in a sentence. A goal moves the thread to Under way.
- finishedWhen: what has to be true for the thread to be finished, each item ticked when it is.
- adminTodos: what the admin owes in the thread. Your own go on your to-do list with add_todo.
- learnings: what this thread taught that should outlast it, each with its target: an agent's handle, for that agent's memory, or a project's key, for that project's rules. The admin decides which to keep when the thread closes.`,
		input: v.object({
			title: v.optional(v.pipe(Text, v.maxLength(THREAD_TITLE_MAX))),
			context: v.optional(Clearable(BRIEF_TEXT_MAX)),
			goal: v.optional(Clearable(BRIEF_LINE_MAX)),
			finishedWhen: v.optional(BriefChecklist),
			adminTodos: v.optional(BriefChecklist),
			learnings: v.optional(
				v.pipe(
					v.array(
						v.object({
							text: BriefLine,
							target: v.pipe(Text, v.maxLength(40)),
						})
					),
					v.maxLength(BRIEF_ITEMS_MAX)
				)
			),
		}),
		durable: true,
		async run({ data, step }) {
			const root = thread
			if (!root) throw new Error('edit_thread_brief works only in a thread.')
			const learnings = data.learnings?.map((learning) => {
				const named = resolveHandle(learning.target)
				return {
					text: learning.text,
					target: named
						? { agent: named }
						: { project: learning.target.toLowerCase() },
				}
			})
			const edited = await step.do('edit', async () =>
				(await roomFor()).editThreadBrief({
					root,
					by: agent,
					edit: { ...data, learnings },
				})
			)
			if (!edited.ok) throw new Error(edited.error)
			return edited.withdrewWrapUp
				? 'Saved. That withdrew the wrap-up that waited, since its card shows the brief as it was: propose again with propose_wrap_up when the thread is ready to close.'
				: 'Saved.'
		},
	})

	const proposeWrapUp = defineTool({
		name: 'propose_wrap_up',
		description: `Propose closing this thread, when its finished-when list is done or its work has come to an end. The admin gets a wrap-up card here with Close thread and Keep working. It shows your outcome, a sentence or two on how the thread went; the brief's finished-when list and learnings as they stand, so put any learning in the brief with edit_thread_brief first; and ${listPrompt('leftovers')}. \`to\` is the member's handle, yourself by default. The admin's open to-dos join the leftovers by themselves, as your open items, and so do the items its pull request left that still wait, for the admin to settle there: leave those out. The admin decides which learnings are kept and where each leftover goes; the room writes them when they close. A later proposal replaces this one, and the admin's next message here, or an agent's edit to the brief, withdraws it. Keep working comes back to you; Close thread closes the thread.`,
		input: v.object({
			outcome: v.pipe(Text, v.maxLength(600)),
			leftovers: v.optional(
				v.pipe(
					v.array(
						v.object({
							text: v.pipe(Text, v.maxLength(LEFTOVER_MAX)),
							to: v.optional(v.pipe(Text, v.maxLength(40))),
							as: v.picklist(outcomesOf('leftovers')),
						})
					),
					v.maxLength(BRIEF_ITEMS_MAX)
				),
				[]
			),
		}),
		durable: true,
		async run({ data, step }) {
			assertBlocks(data.outcome)
			const leftovers = data.leftovers.map((leftover) => {
				const member = leftover.to ? resolveHandle(leftover.to) : agent
				if (!member) throw new Error(`No crew member "${leftover.to}"`)
				return {
					text: leftover.text,
					to:
						leftover.as === 'dropped'
							? { dropped: true as const }
							: { agent: member, as: leftover.as },
				}
			})
			const proposed = await step.do('propose', async () =>
				(await roomFor()).proposeWrapUp({
					agent,
					run,
					outcome: data.outcome,
					leftovers,
				})
			)
			if (!proposed.ok) throw new Error(proposed.error)
			return { output: { messageId: proposed.messageId } }
		},
	})

	const proposeCharter = defineTool({
		name: 'propose_charter',
		description: `Propose an entry for your own room's charter, its memory of the admin, as a card ${here}. A principle is about their philosophy, strategy or taste; a lesson is how they decide in a kind of situation ("When X, they prefer Y, because Z"). It counts only after they keep it, so never act on a proposal as if it were kept.`,
		input: v.object({
			kind: v.picklist(['principle', 'lesson']),
			text: v.pipe(Text, v.maxLength(300)),
			why: v.pipe(Text, v.maxLength(600)),
		}),
		durable: true,
		async run({ data, step }) {
			const messageId = brought(
				await step.do('propose', async () =>
					(await roomFor()).proposeCharter({ author: agent, run, ...data })
				)
			)
			return { output: { messageId } }
		},
	})

	const bringToAdmin = defineTool({
		name: 'bring_to_admin',
		description: `Bring the admin a card ${here}. Kinds:
- decide: you need their call, and the matter is on hold until they answer. Give 2 or 3 short options, or leave them out for Yes and No.
- know: worth knowing, nothing to answer. One or two sentences.
- escalate: it needs more than the crew has, such as the admin's own hands or a Claude Code session. Write the body as a brief that a person or a session could act on cold.
Never act on the admin's behalf and then ask: when something needs their call, it is a decide card.
Their answer comes back to you.`,
		input: v.object({
			kind: v.picklist(['decide', 'know', 'escalate']),
			title: v.pipe(Text, v.maxLength(140)),
			body: v.pipe(Text, v.maxLength(4000)),
			options: v.optional(Options),
		}),
		durable: true,
		async run({ data, step }) {
			assertBlocks(data.body)
			const messageId = brought(
				await step.do('bring', async () =>
					(await roomFor()).bringToAdmin({
						author: agent,
						run,
						kind: data.kind,
						title: data.title,
						body: data.body,
						actions: data.options
							? toActions(data.options)
							: defaultActions[data.kind],
					})
				)
			)
			return { output: { messageId } }
		},
	})

	const proposeChange = defineTool({
		name: 'propose_change',
		description: `Propose a change to your plan. The admin gets a "Change to the plan" card ${here} with Do it and Not yet. Do it saves the decision to your memory and adds the title as a to-do; Not yet saves that to your memory. Either way the answer comes back to you.`,
		input: v.object({
			title: v.pipe(Text, v.maxLength(120)),
			why: v.pipe(Text, v.maxLength(600)),
		}),
		durable: true,
		async run({ data, step }) {
			assertBlocks(data.why)
			const messageId = brought(
				await step.do('bring', async () =>
					(await roomFor()).bringToAdmin({
						author: agent,
						run,
						kind: 'change',
						title: data.title,
						body: data.why,
						actions: [
							{ id: 'do', label: 'Do it' },
							{ id: 'not-yet', label: 'Not yet' },
						],
					})
				)
			)
			return { output: { messageId, title: data.title } }
		},
	})

	const readRoom = defineTool({
		name: 'read_room',
		description:
			'Read the latest messages in a shared room, oldest first, when the room context you were given is not enough: `room` is "ready" for the Ready Room, or a project\'s key.',
		input: v.object({
			room: SharedRoom,
			limit: v.optional(v.pipe(Id, v.minValue(1), v.maxValue(100)), 40),
		}),
		annotations: { readOnlyHint: true },
		async run({ data }) {
			return await (
				await roomFor()
			).recentRoom(await sharedPlace(data.room), data.limit)
		},
	})

	// A tool result reaches the model only as text, so the picture goes to
	// the agent's own model in a harness prompt, and the answer comes back
	// in words.
	const lookAtImage = defineTool({
		name: 'look_at_image',
		description:
			'Look at an image the room keeps and answer a question about it: one the admin attached to a message, shown as "[image 12 attached, 1280×800]", a painting, or an SVG\'s rendering. Ask a pointed question, such as "What does the error say?"; the answer is what you saw, in words.',
		input: v.object({
			id: Id,
			question: v.pipe(Text, v.maxLength(1000)),
		}),
		harness: true,
		annotations: { readOnlyHint: true },
		async run({ data, harness }) {
			const image = await (await roomFor()).image(data.id)
			if (!image) throw new Error(`No image ${data.id}.`)
			const seen = await harness.prompt(
				`This is image ${data.id} (${image.width}×${image.height}). ${answerFromAttached(1)}\n\nAnswer this question about it, plainly and specifically: ${data.question}\n\nQuote any text in it exactly where it matters. Say what is there; do not guess at what is out of frame.`,
				{
					images: [
						{
							type: 'image',
							data: toBase64(new Uint8Array(image.bytes)),
							mimeType: image.mimeType,
						},
					],
				}
			)
			return { output: { looked_at: `image ${data.id}`, seen: seen.text } }
		},
	})

	const readDocument = defineTool({
		name: 'read_document',
		description: `Read a room's document: its current Markdown, its revision, and the \`link\` target to write about it with. Leave out \`room\` for your own room's own documents, which your <crew-context> lists, and set it to "ready" for the handbook's.`,
		input: v.object({
			name: v.pipe(Text, v.maxLength(80)),
			room: v.optional(v.picklist([...roomKeys, READY_ROOM])),
		}),
		annotations: { readOnlyHint: true },
		async run({ data }) {
			const read = await (
				await roomFor()
			).readDocument(data.room ?? ownRoom, data.name)
			if (!read.ok) throw new Error(read.error)
			const { document } = read
			return {
				output: {
					name: document.name,
					link: documentHref(document.id),
					room: document.room,
					revision: document.revision,
					savedBy: document.byName,
					savedAt: document.at,
					markdown: document.text,
				},
			}
		},
	})

	const writeDocument = defineTool({
		name: 'write_document',
		description: `Save a new revision of one of your own room's documents, or start a new one. \`markdown\` is the whole document, not a change to it. \`baseRevision\` is the revision you read and changed, or 0 for a document nobody has written. If someone saved a newer revision since you read it, nothing is saved: read it again, put your change into the current text, and save from the new revision. \`summary\` is one line on what changed, shown in the document's history.`,
		input: v.object({
			name: v.pipe(Text, v.maxLength(80)),
			markdown: Text,
			baseRevision: v.pipe(Id, v.minValue(0)),
			summary: v.pipe(Text, v.maxLength(140)),
		}),
		durable: true,
		async run({ data, step }) {
			assertBlocks(data.markdown, 'saved')
			const saved = await step.do('save', async () =>
				(await roomFor()).writeDocument({
					agent,
					name: data.name,
					text: data.markdown,
					baseRevision: data.baseRevision,
					summary: data.summary,
					run,
				})
			)
			if (!saved.ok) throw new Error(saved.error)
			return {
				output: { revision: saved.revision, link: documentHref(saved.id) },
			}
		},
	})

	const addTodo = defineTool({
		name: 'add_todo',
		description:
			'Add a to-do to your own list, for work you will do. `note` is a short status line, such as "About half written" or "Waiting on Data".',
		input: v.object({
			text: v.pipe(Text, v.maxLength(200)),
			note: v.optional(v.pipe(Text, v.maxLength(80))),
		}),
		async run({ data }) {
			const id = await (
				await roomFor()
			).addTodo(agent, data.text, data.note ?? null, run)
			return { output: { id } }
		},
	})

	const updateTodo = defineTool({
		name: 'update_todo',
		description:
			'Mark one of your to-dos done or not done, or change its note. Pass note as an empty string to clear it.',
		input: v.object({
			id: Id,
			done: v.optional(v.boolean()),
			note: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80))),
		}),
		async run({ data }) {
			const ok = await (
				await roomFor()
			).updateTodo(
				agent,
				data.id,
				{
					done: data.done,
					note: data.note === undefined ? undefined : data.note || null,
				},
				run
			)
			if (!ok) throw new Error(`You have no to-do with id ${data.id}`)
			return 'Updated.'
		},
	})

	const remember = defineTool({
		name: 'remember',
		description:
			'Save a durable fact or decision to your memory, which you read at the start of every run: one fact in at most 400 characters, so split a longer one into several. Never save numbers a query can recompute.',
		input: v.object({ text: v.pipe(Text, v.maxLength(400)) }),
		async run({ data }) {
			return {
				output: {
					id: await (await roomFor()).remember(agent, data.text, null, run),
				},
			}
		},
	})

	const forget = defineTool({
		name: 'forget',
		description: 'Delete a memory that is wrong or no longer true.',
		input: v.object({ id: Id }),
		async run({ data }) {
			if (!(await (await roomFor()).forget(agent, data.id, 'agent', run))) {
				throw new Error(`You have no memory with id ${data.id}`)
			}
			return 'Forgotten.'
		},
	})

	const addOpenItem = defineTool({
		name: 'add_open_item',
		description:
			'Add an item to "Open with you": something waiting on the admin, such as a piece of work to schedule or a decision to make. `tag` is one word for its kind, such as Refactor, Content or Onboarding.',
		input: v.object({
			title: v.pipe(Text, v.maxLength(120)),
			tag: v.optional(v.pipe(Text, v.maxLength(20))),
		}),
		async run({ data }) {
			const id = await (
				await roomFor()
			).addOpenItem(agent, data.title, data.tag ?? null, run)
			return { output: { id } }
		},
	})

	const closeOpenItem = defineTool({
		name: 'close_open_item',
		description:
			'Close an "Open with you" item that is done or no longer open.',
		input: v.object({ id: Id }),
		async run({ data }) {
			if (!(await (await roomFor()).closeOpenItem(agent, data.id, run))) {
				throw new Error(`You have no open item with id ${data.id}`)
			}
			return 'Closed.'
		},
	})

	const passNote = defineTool({
		name: 'pass_note',
		description:
			'Ask another crew member for a small favour, such as one check or one number, with a note where you are talking: this room or this thread. Write their handle in `to`. They run as themselves and see only your note and the replies, not where you asked it or anything you have been told, so the note must stand alone: the situation in a few sentences, then the ask. Their reply reaches you as a <favour-reply> when their run ends.',
		input: v.object({
			to: v.picklist(crewKeys.map(handleOf)),
			body: v.pipe(Text, v.maxLength(2000)),
		}),
		durable: true,
		async run({ data, step }) {
			const helper = resolveHandle(data.to)
			if (!helper) throw new Error(`No crew member answers to ${data.to}.`)
			const note = await writeAndWake(step, data.body, async () =>
				(await roomFor()).passNote({
					asker: agent,
					helper,
					body: data.body,
					run,
				})
			)
			return { output: { favour: note.message.id } }
		},
	})

	const replyToFavour = defineTool({
		name: 'reply_to_favour',
		description: favour
			? 'Answer this favour. Set close when it is done. The asker hears you when this run ends.'
			: 'Reply to a favour you asked, to ask more: the one whose <favour-reply> this run received, or another by its favour id. Set close when you have what you need. Saying nothing more also closes it, as answered, when this run ends.',
		input: v.object({
			// Defaults to the favour this run is in.
			favour: v.optional(v.pipe(Text, v.maxLength(40))),
			body: v.pipe(Text, v.maxLength(4000)),
			close: v.optional(v.boolean(), false),
		}),
		durable: true,
		async run({ data, step }) {
			const { closed } = await writeAndWake<Written & { closed: boolean }>(
				step,
				data.body,
				async () =>
					(await roomFor()).postInFavour({
						agent,
						root: data.favour ?? null,
						body: data.body,
						close: data.close,
						run,
					})
			)
			return closed ? 'Replied, and the favour is closed.' : 'Replied.'
		},
	})

	return [
		postToCrew,
		postToRoom,
		proposeCharter,
		bringToAdmin,
		proposeChange,
		readRoom,
		...(options.seesImages ? [lookAtImage] : []),
		writeDocument,
		passNote,
		...(shared ? [takeToThread] : []),
		...(thread
			? [editThreadBrief, proposeWrapUp, proposeOutcomesTool(agent, run)]
			: []),
		replyToFavour,
		readDocument,
		addTodo,
		updateTodo,
		remember,
		forget,
		addOpenItem,
		closeOpenItem,
	]
}
