import { Agent, type Connection } from 'agents'
import {
	adminAuthor,
	AnswerPickSchema,
	isSharedPlace,
	activeAgent,
	threadRootOf,
	projectOfPlace,
	mergeTicksOf,
	projectPlace,
	sameRepo,
	startsNoThread,
	READY_ROOM,
	type SharedPlaceType,
	crew,
	crewNames,
	crewKeys,
	displayName,
	draftTitle,
	activeCrew,
	everyoneTo,
	fixedRouting,
	githubAccess,
	githubEventLine,
	githubPrefix,
	GITHUB_AUTHOR,
	GITHUB_CLOSED_DAYS,
	GITHUB_DEPLOY_DAYS,
	type GithubEventType,
	type GithubLogType,
	type GithubRepoType,
	handleOf,
	routeTo,
	replyTo,
	routesThroughClef,
	isCrewKey,
	BriefEditSchema,
	threadStage,
	type BriefEditType,
	type LearningType,
	type WrapUpAnswerType,
	type WrapUpChoicesType,
	type WrapUpType,
	learningTargetName,
	LEFTOVER_MAX,
	rulesThatFit,
	wrapUpAnswers,
	wrapUpChoices,
	roomKeys,
	roomNames,
	roomOfPlace,
	meetingDue,
	mentionedCrew,
	mentionsEveryone,
	placeOf,
	threadPlace,
	threadTitle,
	currentSketch,
	isFlow,
	stepLabel,
	type MessagePlaceType,
	roomOf,
	SITREP,
	ATTENTION_LOG,
	DOCUMENT_MAX,
	WEEKLY_PLAN,
	WEEKLY_PLAN_MAX,
	SKETCHES_PER_HOUR,
	type ActionType,
	type AgentStatusType,
	type CardType,
	type UsernameWordType,
	type AdminChangeType,
	type CharterEntryType,
	type CharterKeyType,
	type CommandType,
	type CommonKnowledgeType,
	type ProjectType,
	type CrewKey,
	type CrewMessageType,
	type DocumentRoomType,
	type DocumentSummaryType,
	type DocumentType,
	type GithubDraftType,
	type ImageMimeType,
	type MessageImageType,
	type RevisionTextType,
	type RevisionType,
	type RoomKey,
	type MemoryType,
	type OpenItemType,
	type PlaceType,
	type RoomEvent,
	type RoomSnapshotType,
	type RoomStateType,
	type AgentRoomType,
	type FavourType,
	type ThreadsType,
	threadHref,
	documentHref,
	type ThreadStartType,
	type ThreadType,
	type RoutingType,
	type RunType,
	type SketchOriginType,
	type SketchType,
	type StepActionType,
	type PainterStyleInputType,
	type PainterStyleType,
	type PaintingType,
	type SvgRefType,
	type WeeklyType,
	type WorkspaceType,
	withImageLines,
} from '../../shared/crew'
import {
	briefingText,
	timelineText,
	type BriefedProjectType,
	type FavourNoteType,
	type UnreadTimeline,
	triageBriefingText,
} from './briefing'
import { type BriefedFocusType, type FocusRow, toFocus } from './focus'
import {
	addStandard,
	adoptionEdit,
	assignSweep,
	decideStandard,
	editStandard,
	findStandard,
	noteStandard,
	reposToSweep,
	proposalBody,
	pruneAdoption,
	readStandards,
	setAdoption,
	standardById,
	standardText,
	sweepTodo,
	type AdoptionChange,
	type BriefedStandardsType,
} from './standards'
import {
	listTypes,
	type ListItem,
	type SettledItem,
	type ThreadLists,
} from '../../shared/thread-lists'
import { itemRef, type SettleInputType } from '../../shared/pull-request-items'
import { canSweep, type StandardInputType } from '../../shared/standards'
import {
	FocusInputSchema,
	focusOf,
	type FocusInputType,
	type FocusType,
} from '../../shared/focus'
import {
	clefRequest,
	readClefReply,
	withOutcome,
	type ClefOutcome,
} from './clef'
import {
	clefExamples,
	logCorrection,
	logDecision,
	logPrediction,
} from './clef-log'
import { fauxClefReply } from './faux-clef'
import { answeredEntry, CHARTER_ACTIONS, editedEntry } from './charter'
import { checkSave, startingDocuments, type SavedDocument } from './documents'
import {
	addHandbookDocument,
	addSuggestion,
	briefedHandbook,
	changedNote,
	decideSuggestion,
	editHandbookDocument,
	findHandbookDocument,
	handbook,
	linkSuggestion,
	orderHandbook,
	requiredReaders,
	settleSuggestion,
	suggestionBody,
	type HandbookNote,
} from './handbook'
import type {
	HandbookDocumentInputType,
	HandbookEditType,
	HandbookType,
} from '../../shared/handbook'
import { openingLines } from '../../shared/blocks'
import {
	draftText,
	filingReport,
	findPersonalData,
	githubConfigured,
	githubFor,
	namedWords,
	personalDataRefusal,
} from './github'
import {
	optionLabel,
	paintingPickReports,
	sketchPickReports,
	withApproval,
} from './picks'
import { answering, pickNotes } from './answers'
import { sideBySideAnswers } from '../../shared/answers'
import {
	daysBefore,
	githubDeploys,
	githubItemOf,
	githubItems,
	liveCommit,
	markGithubDeployLive,
	pruneGithubLog,
	quotedGithubLine,
	removeGithubItem,
	takeDelivery,
	workersAwaitingLive,
	writeGithubDeploy,
	writeGithubItem,
	type WebhookResult,
} from './github-log'
import {
	forgetProjectRepos,
	keyGithubLogByProject,
	markRepoChecked,
	projectRepos,
	repoTaken,
	resolveGithubTarget,
	setProjectRepos,
} from './github-repos'
import { leftThisHour } from './hourly'
import {
	addSubflow,
	approvalNote,
	approveFlow,
	isApproved,
	findStep,
	mixInCurrent,
	pickVersion,
	replyWithVersions,
	requestStep,
	setApproval,
	stepRequestReport,
} from './flows'
import {
	loadImage,
	pruneImages,
	saveImage,
	type Exec,
	type ImageKind,
} from './image-store'
import { imageInfo, signedImageUrl } from '../images'
import { DEFAULT_PAINTER_STYLES } from '../painter'
import { reservePaintings, svgsLeft, type PaintStyle } from './paintings'
import { dmSegmenter, type DmChunk, type DmCut } from './dm-stream'
import { RunLog, type RunLogKey } from './run-log'
import {
	addConversationKeys,
	addThreadMembers,
	addTurnConversations,
	foldThreads,
	moveFavoursOutOfThreads,
	keyRunsByConversation,
	keyTurnsByAgent,
} from './conversations'
import {
	addMember,
	closedSince,
	addThreadBriefs,
	briefOf,
	insertThread,
	lifeOf,
	openThreadRows,
	openThreadsText,
	saveThread,
	SEED_MESSAGES,
	sharedSource,
	threadMembers,
	projectRoomOf,
	threadRow,
	shownThreadRows,
	threadText,
	type ThreadRow,
} from './threads'
import {
	step as stepThread,
	type Stepped as ThreadStepped,
	type ThreadEvent,
} from './thread-lifecycle'

type CloseEvent = Extract<ThreadEvent, { type: 'close' }>
import { ELSEWHERE_DAYS, elsewhereText } from './elsewhere'
import {
	appendLog,
	endSession,
	insertSession,
	meetingLine,
	meetingReminder,
	meetingText,
	readCap,
	returnSessionBriefing,
	sessionIn,
	sessionOfBrief,
	sessionOfThread,
	sinceFor,
	type GithubPlanType,
	takeSessionBriefing,
	writeCap,
	type SessionRow,
} from './weekly-plan'
import {
	COACH,
	COACH_RITUAL,
	localDate,
	MEETING_OPENING,
} from '../../shared/weekly-plan'
import { feedbackWaiting } from '../feedback'
import { alertCounts, alertsRefusal } from './security'
import {
	askedFavour,
	askerTurnsIn,
	favourOf,
	favourRow,
	favoursAskedIn,
	favourText,
	insertFavour,
	saveFavour,
	shownFavourRows,
	step,
	type FavourEvent,
	type FavourRow,
	type FavourSide,
} from './favours'
import {
	favourOfRun,
	MAIN_RUN,
	placeForRun,
	placeOfRun,
	rootOfRun,
	sharedRun,
	settledStatus,
	INPUT_QUEUED_MS,
	queuedConversations,
	threadOfRun,
	threadRun,
	type RunKey,
	type RunPlace,
} from './runs'
import type { StepChange } from './steps'
import {
	cardsAnswered,
	cardsWaiting,
	conversationOf,
	favourCardsForMemory,
	githubDraftsInRun,
	holdsFavour,
	openCardCounts,
} from './cards'
import { keepsakesYaml } from './export'
import { deleteKept, moveKept, readKept, type KeptResult } from './kept'
import type { KeptMoveType, KeptRefType } from '../../shared/kept'
import type { FeedbackOutcome, FeedbackTriageType } from '../../shared/feedback'
import { dataBindings, peopleOf } from '../data'
import {
	connectSeededProject,
	databaseLine,
	forgetProjectData,
	readProjectData,
	resolveDataTarget,
	setProjectData,
	type DataNeed,
} from './project-data'
import {
	ProjectDataInputSchema,
	type DataReadersType,
	type ProjectDataInputType,
	type ProjectDataType,
} from '../../shared/project-data'
import { isWeeklyCard, olderThan, RETIRED } from '../../shared/weekly'
import {
	answerOlderBriefs,
	readStatusLines,
	waitingBriefs,
	writeStatusLine,
} from './weekly'
import { briefFactsText, briefNumbersPost, weeklyFacts } from './weekly-facts'
import {
	feedbackSources,
	feedbackTriage,
	forgetProjectFeedback,
	issueRepo,
	offerFeedback,
	offeredSince,
	removeFeedbackSource,
	saveFeedbackSource,
	scopeFeedbackByProject,
	settleFeedback,
	triageFeedback,
} from './feedback-store'
import {
	addThreadItems,
	allUndecided,
	editParkedText,
	putInThread,
	keepBoxes,
	parkedByIds,
	parkedChangeNotes,
	parkedItems,
	parkStranded,
	proposeOutcome,
	pruneParked,
	pullRequestRitualText,
	setParkedState,
	settleItem,
	stateChange,
	fileableItems,
	threadItems,
	threadOfItem,
	undecidedItems,
	type ClosedPullRequest,
	type FoundBox,
} from './parked'
import {
	forgetProjectRituals,
	ritual,
	ritualChangeNote,
	rituals,
	ritualsFor,
	seedRituals,
	setRitual,
} from './rituals'
import type {
	ParkedItemType,
	ParkedStateInputType,
	RitualInputType,
	RitualType,
} from '../../shared/rituals'
import {
	VERIFY_AGENT,
	VERIFY_AUTHOR,
	type VerifyPlanType,
	type VerifyRequestType,
} from '../../shared/verify'
import { verifyBriefingText } from '../verify/briefing'
import { browserExecutor } from '../verify/browser-executor'
import { checkPlan } from '../verify/plan'
import {
	checkOrigins,
	failureCard,
	runCheck,
	toMergedLines,
} from '../verify/run'
import {
	finishCheck,
	forgetProjectChecks,
	mergedLines,
	offerLive,
	OFFER_WINDOW_DAYS,
	proposePlan,
	requestCheck,
	setReport,
	skipCheck,
	startCheck,
	takeBriefing,
	tendChecks,
	verificationById,
	verifications,
} from '../verify/store'

// The room's one instance. Renaming it starts a fresh room and leaves the
// production data behind: change the schema with an in-place migration in
// the constructor instead.
export const ROOM = 'crew'

// Every agent's one Flue conversation: its running memory, which covers the
// shared rooms and its own room, so it never runs twice at once.
export const CONVERSATION = MAIN_RUN

export type Wake = {
	agent: CrewKey
	body: string
	messageId: string
	place: PlaceType
	// A thread's first message: its member works in the thread's own
	// conversation.
	thread?: { root: string }
	// A favour's note, and who is woken: its helper works in the favour's
	// own conversation, and its asker hears in the one that passed the note.
	favour?: { root: string; to: FavourSide; run: RunKey }
	// The agent itself, having taken a shared room's message to a thread of
	// its own: a <thread-start>, not the admin writing.
	opensThread?: true
	// The admin's message: it goes to the agent as a user turn, whose reply
	// streams, not as a signal.
	userTurn?: true
	// A shared room's thread: the conversation this wake creates records it
	// (ConversationData), and runs at low effort.
	shared?: true
}

// Where the admin's message goes (routeAdmin), and what CLEF would have done
// with it, for its label: still on its way when the admin picked, and null if
// CLEF fails.
type AdminRouting = {
	text: string
	predicted: RoutingType | Promise<RoutingType | null>
	routing: RoutingType
}

// The message table also has other_view_of, from a removed feature.
// Nothing reads or writes it; dropping a column is not worth a migration.
type MessageRow = {
	id: string
	at: string
	author: string
	author_name: string
	body: string
	routing: string | null
	card: string | null
	answer: string | null
	place: MessagePlaceType
	parent: string | null
	corrected: string | null
	receipt: number
	// No longer written: a thread run's start is in conversation_run.
	thread_run_at: string | null
	// JSON: Array<MessageImageType>.
	images: string | null
	// JSON: GithubEventType.
	github: string | null
	woken_by: string | null
	// JSON: AnswerPickType. Older rows hold { chosen, by, at }, from the
	// removed other-view feature, which reads as no pick.
	pick: string | null
}

type CharterRow = {
	id: number
	room: CharterKeyType
	kind: CharterEntryType['kind']
	text: string
	why: string | null
	status: CharterEntryType['status']
	at: string
	kept_at: string | null
}

// The Situation Report's one row, from before it was a document.
type SitrepRow = {
	text: string
	by: string
	by_name: string
	at: string
}

type DocumentRow = {
	id: number
	room: DocumentRoomType
	name: string
	revision: number
	by_name: string | null
	at: string | null
}

type RevisionRow = {
	revision: number
	summary: string
	by: string
	by_name: string
	at: string
}

// A Situation Report line from before the report was one document.
type SitrepTrackRow = {
	agent: string
	track: string
	text: string
	by: string
	by_name: string
	at: string
}

const DISMISS = { id: 'dismiss', label: 'Dismissed' }
const FILE = { id: 'file', label: 'File it' }

type IdRow = { id: number }
type CountRow = { count: number }

type Playbook = { kind: 'metric' | 'chart' | 'style'; domain: string | null }

// An agent's mention of an agent from another room wakes it, at most this
// many times an hour, so two agents cannot keep waking each other. Every
// end-to-end test file shares one room, and their favours would use up six
// and starve whichever file ran last, so the scripted model gets more.
const AGENT_WAKES_PER_HOUR = 6
const FAUX_WAKES_PER_HOUR = 100
// A room's principal and associate may talk back and forth this many turns
// in a row before the admin says something; a discussion longer than that
// waits.
const SNAPSHOT_MESSAGES = 200
// How often a streamed reply in progress goes out to the browsers.
const DM_PUSH_MS = 150

const now = () => new Date().toISOString()
// Done to-dos stay in view this long.
const twoWeeksAgo = () => new Date(Date.now() - 14 * 86_400_000).toISOString()

// Every key an agent had before it was keyed by its seat, and the seat it
// holds now. Stored rows still carry these until the migrations rename them.
const OLD_AGENT_KEYS: Record<string, CrewKey> = {
	riker: 'command-1',
	data: 'command-2',
	product: 'product-1',
	geordi: 'product-1',
	library: 'library-1',
	hoshi: 'library-1',
	growth: 'learnership-1',
	guinan: 'learnership-1',
}

// Where each agent's messages went before the agents had rooms of their
// own, for the migrations that ran then.
const OLD_ROOM_OF: Record<string, string> = {
	'command-1': 'room:command',
	'command-2': 'room:command',
	'product-1': 'room:product',
	'product-2': 'room:product',
	'library-1': 'room:library',
	'learnership-1': 'room:learnership',
}

const SUNLO_DESCRIPTION =
	'A language-learning app: spaced-repetition flashcards (FSRS) in decks, one per language; a community phrase library with translations; phrase requests, where learners ask for phrases and others answer; playlists; and friend chat.'

const toMessage = (row: MessageRow): CrewMessageType => ({
	id: row.id,
	at: row.at,
	author: row.author,
	authorName: row.author_name,
	body: row.body,
	images: row.images ? (JSON.parse(row.images) as Array<MessageImageType>) : [],
	routing: row.routing ? (JSON.parse(row.routing) as RoutingType) : null,
	card: row.card ? (JSON.parse(row.card) as CrewMessageType['card']) : null,
	answer: row.answer
		? (JSON.parse(row.answer) as CrewMessageType['answer'])
		: null,
	place: row.place,
	corrected: row.corrected ? (JSON.parse(row.corrected) as RoutingType) : null,
	receipt: row.receipt === 1,
	parent: row.parent,
	github: row.github ? (JSON.parse(row.github) as GithubEventType) : null,
	wokenBy: row.woken_by,
	pick: row.pick
		? (AnswerPickSchema.safeParse(JSON.parse(row.pick)).data ?? null)
		: null,
})

const toDocumentSummary = (row: DocumentRow): DocumentSummaryType => ({
	id: row.id,
	room: row.room,
	name: row.name,
	revision: row.revision,
	byName: row.by_name,
	at: row.at,
})

const toRevision = (row: RevisionRow): RevisionType => ({
	revision: row.revision,
	summary: row.summary,
	by: row.by,
	byName: row.by_name,
	at: row.at,
})

const toCharter = (row: CharterRow): CharterEntryType => ({
	id: row.id,
	kind: row.kind,
	text: row.text,
	why: row.why,
	status: row.status,
	at: row.at,
	keptAt: row.kept_at,
})

type PainterStyleRow = Omit<PainterStyleType, 'examples'> & { examples: string }

const toPainterStyle = (row: PainterStyleRow): PainterStyleType => ({
	...row,
	examples: JSON.parse(row.examples) as Array<MessageImageType>,
})

// For SQL that keeps only the crew's and the admin's messages.
const CREW_KEYS = JSON.stringify(crewKeys)

// Keys in the room's key-value storage.
const PUBLIC_ORIGIN = 'public-origin'
const PAINTER_STYLES_SEEDED = 'painter-styles-seeded'
// Read once, by keyGithubLogByProject: when the one repository the GitHub
// log followed was filled from GitHub's API.
const GITHUB_CHECKED_AT = 'github-checked-at'
// Pages of 100 read from GitHub's issue list in one check.
const GITHUB_OPEN_PAGES = 10
const GITHUB_RECENT_PAGES = 3

// One instance, named ROOM, holds the shared rooms and each subject's room,
// each agent's workspace (to-dos, memory, open items), the charter, CLEF's
// decision log, and the admin's WebSockets. It is an Agents SDK Agent with
// no model: browsers connect with useAgent, and its state (each agent's
// status) syncs to them. Flue's agent Durable Objects keep only their own
// conversations.
export class CrewRoom extends Agent<Env, RoomStateType> {
	initialState: RoomStateType = {
		statuses: {},
		weekly: {
			briefAt: null,
			meetingAt: null,
			timezone: 'America/New_York',
		},
		openCards: {},
	}

	private exec: Exec = <T>(
		query: string,
		...bindings: Array<string | number | null | ArrayBuffer>
	) => this.ctx.storage.sql.exec(query, ...bindings).toArray() as Array<T>

	private runLog = new RunLog(
		(strings, ...values) => this.sql(strings, ...values),
		(run) => this.push({ type: 'run', run })
	)

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env)
		this.sql`
			create table if not exists message (
				id text primary key,
				at text not null,
				author text not null,
				author_name text not null,
				body text not null,
				routing text,
				card text,
				answer text,
				-- "ready" or "project:<key>" for a shared room, "room:<room key>" for
				-- a subject's room,
				-- "thread:<first message id>" for a message in a thread or a
				-- favour, a run's cards and receipt too.
				place text not null,
				-- On a message in a thread, the thread's first message.
				parent text,
				corrected text,
				-- 1 for the room's receipt of an agent's edits, not the agent speaking.
				receipt integer not null default 0
				-- Columns added later include \`run\` (addConversationKeys): the Flue
				-- conversation that posted it, \`memory\`, \`shared:<place>\` or
				-- \`thread:<root>\`.
			);
			create index if not exists message_at on message (at);
			create index if not exists message_author on message (author, at);
			create table if not exists todo (
				id integer primary key autoincrement,
				agent text not null,
				text text not null,
				note text,
				done integer not null default 0,
				at text not null,
				done_at text
				-- Added later (addThreadBriefs): \`thread\`, the root of the
				-- thread a to-do belongs to.
			);
			create table if not exists memory (
				id integer primary key autoincrement,
				agent text not null,
				text text not null,
				at text not null,
				kind text not null default 'fact',
				domain text
			);
			create table if not exists open_item (
				id integer primary key autoincrement,
				agent text not null,
				title text not null,
				tag text,
				at text not null,
				closed_at text
			);
			-- How far an agent has read each timeline (a message's place).
			create table if not exists cursor (
				agent text not null,
				place text not null,
				at text,
				pending_at text,
				primary key (agent, place)
			);
			create table if not exists seen (
				uid text not null,
				place text not null,
				at text not null,
				primary key (uid, place)
			);
			create table if not exists clef_decision (
				message_id text primary key,
				text text not null,
				predicted text not null,
				final text not null,
				corrected text,
				outcomes text not null default '{}',
				at text not null
			);
			create table if not exists agent_wake (at text not null);
			-- When the admin started the meeting for each week's brief.
			create table if not exists meeting (
				brief_at text primary key,
				started_at text not null
			);
			create table if not exists common_knowledge (
				id integer primary key autoincrement,
				text text not null,
				at text not null
			);
			-- A room's named document. Its revision is the current one: 0 until
			-- someone writes it.
			create table if not exists document (
				id integer primary key autoincrement,
				room text not null,
				name text not null collate nocase,
				revision integer not null default 0,
				unique (room, name)
			);
			create table if not exists document_revision (
				document integer not null,
				revision integer not null,
				text text not null,
				summary text not null,
				by text not null,
				by_name text not null,
				at text not null,
				primary key (document, revision)
			);
			-- The crew's handbook: the Ready Room's documents
			-- (worker/crew/handbook.ts), which only the admin writes.
			create table if not exists handbook (
				document integer primary key,
				description text not null default '',
				position integer not null,
				retired_at text,
				updated_at text not null
			);
			create table if not exists handbook_reader (
				document integer not null,
				agent text not null,
				primary key (document, agent)
			);
			-- state is proposed, kept, applied or declined.
			create table if not exists handbook_suggestion (
				id integer primary key autoincrement,
				document integer not null,
				agent text not null,
				passage text not null,
				why text not null,
				state text not null,
				message_id text,
				at text not null,
				decided_at text
			);
			-- Each agent's one line on where its work stands this week, which
			-- the weekly brief quotes.
			create table if not exists status_line (
				agent text primary key,
				text text not null,
				at text not null
			);
			-- The messages delivered to an agent's current run in each Flue
			-- conversation (keyRunsByConversation adds the conversation). A
			-- message reaches one conversation of an agent, so the key leaves the
			-- conversation out.
			create table if not exists run_message (
				agent text not null,
				message_id text not null,
				primary key (agent, message_id)
			);
			-- When each agent's current run in each Flue conversation started:
			-- \`memory\`, \`shared:<place>\` for a shared room, or \`thread:<first
			-- message id>\` for a thread it owns (RunKey in worker/crew/runs.ts).
			create table if not exists conversation_run (
				agent text not null,
				conversation text not null,
				at text not null,
				primary key (agent, conversation)
			);
			-- Each message or signal sent to an agent's conversation that no run
			-- has read yet, one row each: a run reads them one at a time, and a
			-- busy conversation takes more while it runs.
			create table if not exists conversation_input (
				agent text not null,
				conversation text not null,
				at text not null
			);
			create index if not exists conversation_input_agent
				on conversation_input (agent, conversation);
			-- Every workspace edit, so a run's receipt lists what it changed.
			-- \`run\` (addEditRuns) is the conversation the edit was made in.
			create table if not exists edit_log (
				agent text not null,
				what text not null,
				at text not null
			);
			create table if not exists charter (
				id integer primary key autoincrement,
				kind text not null,
				text text not null,
				why text,
				status text not null,
				at text not null,
				kept_at text
			);
			-- Nothing reads it at runtime: an agent's character is the one in
			-- code. It keeps the admin's old rewrites for the export.
			create table if not exists character (
				agent text primary key,
				text text not null,
				at text not null
			);
			-- What the admin changed for an agent, until its next run reads it.
			create table if not exists admin_change (
				id integer primary key autoincrement,
				agent text not null,
				what text not null,
				at text not null
			);
			-- product-2's mockups: the HTML it wrote, and the picture the Worker
			-- took of it.
			create table if not exists sketch (
				id integer primary key autoincrement,
				agent text not null,
				label text not null,
				idea text not null,
				html text not null,
				frame text not null,
				image blob not null,
				mime_type text not null,
				at text not null
			);
			-- Pictures kept by id: the admin's uploads ("upload"), paintings
			-- ("painting"), an SVG's rendering ("svg") and a sketch's picture
			-- copied for the painter ("sketch"). A sketch keeps its own picture
			-- in its own row too.
			create table if not exists image (
				id integer primary key autoincrement,
				kind text not null,
				author text not null,
				mime_type text not null,
				width integer not null,
				height integer not null,
				-- Empty when the picture is in image_part.
				bytes blob not null,
				at text not null
			);
			-- A picture over one row's 2 MB, in order.
			create table if not exists image_part (
				image integer not null,
				part integer not null,
				bytes blob not null,
				primary key (image, part)
			);
			-- The styles product-2's painter paints in. examples is JSON:
			-- Array<MessageImageType>.
			create table if not exists painter_style (
				id integer primary key autoincrement,
				name text not null collate nocase unique,
				description text not null,
				prompt text not null,
				model text not null,
				examples text not null default '[]',
				at text not null
			);
			-- One style's painting from one paint call. image or svg is set when
			-- it worked, error when it did not.
			create table if not exists painting (
				id integer primary key autoincrement,
				agent text not null,
				label text not null,
				style text not null,
				model text not null,
				prompt text not null,
				image integer,
				svg integer,
				error text,
				at text not null
			);
			-- SVGs: product-2's own, or a vector model's. png is its rendering in
			-- the image table, when that worked.
			create table if not exists svg (
				id integer primary key autoincrement,
				author text not null,
				title text not null,
				text text not null,
				width real not null,
				height real not null,
				png integer,
				at text not null
			);
			create index if not exists message_place on message (place, at);
			create index if not exists painting_by_agent on painting (agent, at);
			create index if not exists painting_by_svg on painting (svg);
			create index if not exists svg_by_author on svg (author, at);
			-- An agent's run and the steps it took, as JSON: the last RUNS_KEPT
			-- runs of each agent. A thread's run has the thread's first message;
			-- any other run has none.
			create table if not exists run (
				id integer primary key autoincrement,
				agent text not null,
				thread text,
				submission text not null,
				started_at text not null,
				ended_at text,
				outcome text not null,
				message_id text,
				steps text not null default '[]',
				dropped integer not null default 0
			);
			create index if not exists run_by_submission on run (agent, submission);
			-- The room's copy of the repository's open issues and pull requests,
			-- and of those closed in the last GITHUB_CLOSED_DAYS. GitHub's
			-- webhook keeps it current, and the hourly cron checks it against
			-- the API. labels is JSON: Array<string>. This is its first shape:
			-- keyGithubLogByProject rebuilds it, and github_deploy, keyed by
			-- project and repository.
			create table if not exists github_item (
				number integer primary key,
				kind text not null,
				title text not null,
				url text not null,
				labels text not null default '[]',
				milestone text,
				state text not null,
				updated_at text not null,
				closed_at text
			);
			-- The apps the admin builds. keyGithubLogByProject moves repo into
			-- project_repo and drops it.
			create table if not exists project (
				key text primary key,
				name text not null,
				repo text,
				url text,
				description text not null default '',
				created_at text not null
			);
			-- Each project's GitHub repositories, its main one at position 0
			-- (worker/crew/github-repos.ts).
			create table if not exists project_repo (
				repo text primary key collate nocase,
				project text not null,
				position integer not null,
				checked_at text
			);
			-- The admin's focus for each project, keyed by the project's key.
			-- A project with no row is active with no stance.
			create table if not exists focus (
				project text primary key,
				state text not null,
				stance text not null default '',
				milestone text,
				updated_at text not null
			);
			-- Fleet standards and each repository's adoption of them
			-- (worker/crew/standards.ts).
			create table if not exists standard (
				id integer primary key autoincrement,
				name text not null collate nocase,
				rule text not null,
				minimal text not null default '',
				fuller text not null default '',
				detect text not null default '',
				notes text not null default '',
				status text not null,
				why text,
				proposed_by text,
				sweep_agent text,
				sweep_at text,
				at text not null,
				updated_at text not null
			);
			create unique index if not exists standard_name on standard (name)
			where status != 'dropped';
			create table if not exists standard_adoption (
				standard integer not null,
				project text not null,
				repo text not null collate nocase,
				state text not null,
				note text not null default '',
				review_at text,
				by text not null,
				by_name text not null,
				at text not null,
				primary key (standard, repo)
			);
			-- Each project's database reader, which only the admin sets
			-- (worker/crew/project-data.ts). A project with no row has none.
			create table if not exists project_data (
				project text primary key,
				kind text not null,
				binding text not null,
				activity_queries integer not null default 0,
				notes text not null default '',
				updated_at text not null
			);
			-- Each webhook delivery's X-GitHub-Delivery, so a redelivery posts
			-- nothing twice.
			create table if not exists github_delivery (
				id text primary key,
				at text not null
			);
			-- Each Worker that Workers Builds built from a commit on main, kept
			-- for GITHUB_DEPLOY_DAYS. outcome is deployed, failed or cancelled.
			-- built_at is when its first run finished, and ran_at its latest.
			-- live_at is when the Worker first answered with this commit or a
			-- later one.
			create table if not exists github_deploy (
				worker text not null,
				sha text not null,
				outcome text not null,
				built_at text not null,
				ran_at text not null,
				live_at text,
				url text not null,
				primary key (worker, sha)
			);
			-- The crew's triage of each item of a project's feedback, keyed by
			-- the project and the item's id there. A later triage of the same
			-- item replaces it. A room from before projects has this table
			-- keyed by feedback_id alone until scopeFeedbackByProject runs.
			create table if not exists feedback_triage (
				project text not null,
				feedback_id text not null,
				outcome text not null,
				room text not null,
				issue integer,
				-- The repository issue is on; null means the project's main one.
				repo text,
				note text,
				agent text not null,
				at text not null,
				primary key (project, feedback_id)
			);
			-- Each item the admin has handed to a triage run. Only these can be
			-- triaged, so a made-up id is refused.
			create table if not exists feedback_offer (
				project text not null,
				feedback_id text not null,
				at text not null,
				primary key (project, feedback_id)
			);
			-- Where a project serves its feedback (docs/feedback-endpoint.md).
			-- secret names the Worker secret that holds the token, which is
			-- never stored here. settled_cursor is where the next read starts.
			create table if not exists feedback_source (
				project text primary key,
				url text not null,
				secret text not null,
				settled_cursor text,
				updated_at text not null
			);
			-- The admin's rituals (worker/crew/rituals.ts): a prompt an agent
			-- runs when its trigger fires. prompt is null while it is the one in
			-- code (shared/rituals.ts); project is null for every project.
			create table if not exists ritual (
				key text primary key,
				name text not null,
				trigger text not null,
				agent text not null,
				prompt text,
				prompt_at text,
				enabled integer not null,
				project text,
				updated_at text not null
			);
			-- The boxes a closed pull request left unchecked, in its thread or
			-- on the parked list (worker/crew/parked.ts, addThreadItems). found is the text as found, which the
			-- admin's rewording leaves alone, so a second delivery parks nothing
			-- twice.
			create table if not exists parked_item (
				id integer primary key autoincrement,
				project text not null,
				repo text not null,
				number integer not null,
				pr_title text not null,
				pr_url text not null,
				heading text,
				text text not null,
				found text not null,
				source text not null,
				state text not null,
				issue text,
				agent text,
				at text not null,
				updated_at text not null,
				unique (project, repo, number, source, found)
			);
			-- Each browser check of a merged pull request (worker/verify/).
			-- state is offered, proposed, running, passed, failed or skipped;
			-- plan and results hold JSON (shared/verify.ts). reported_at is
			-- when the deciding agent's briefing carried the outcome.
			create table if not exists verification (
				id integer primary key autoincrement,
				project text not null,
				repo text not null,
				number integer not null,
				sha text not null,
				title text not null,
				url text not null,
				message_id text,
				state text not null,
				reason text,
				plan text,
				results text,
				by text,
				requested_by text,
				offered_at text not null,
				decided_at text,
				started_at text,
				finished_at text,
				reported_at text,
				report_id text
			);
			create index if not exists verification_pr
				on verification (project, repo, number);
			-- One row for each user turn the admin's message became, one per
			-- agent it went to. A run claims the oldest unclaimed one in its
			-- conversation as its trigger, and the room saves the streamed reply
			-- as reply_id.
			-- The row is written before the turn is sent, so the run can claim it
			-- as soon as it starts; submission follows once Flue admits the turn.
			create table if not exists dm_turn (
				message_id text not null,
				agent text not null,
				submission text,
				at text not null,
				claimed integer not null default 0,
				reply_id text,
				done integer not null default 0,
				conversation text not null default 'memory',
				primary key (message_id, agent)
			);
			-- Every thread the admin keeps with the crew (README, "Threads"). Its
			-- first message, root, is in the timeline of place, the room it lives
			-- in; its replies are in place thread:<root>, and each of its members
			-- (thread_member) has a conversation thread:<root>. agent: the agent it
			-- was started with, null for a shared room's thread nobody was woken in
			-- when it began. kind: compose, message, project or meeting. source:
			-- the shared room's message a project thread was started from.
			-- started_by: "admin:<uid>", or the agent that started it. seeded is
			-- no longer read: an agent's first run in a thread, the one that reads
			-- where it began, is the one with no cursor there.
			create table if not exists thread (
				root text primary key,
				place text not null,
				agent text,
				kind text not null,
				project text,
				source text,
				started_by text not null,
				at text not null,
				seeded integer not null default 0,
				closed_at text,
				closed_by text
				-- Columns added later (addThreadBriefs): the brief, title, context,
				-- goal, finished_when, admin_todos, learnings and outcome.
			);
			create index if not exists thread_place on thread (place);
			create index if not exists thread_agent on thread (agent);
			-- The agents in each thread: the one it was started with, and in a
			-- shared room every agent woken in it since. Nobody leaves.
			create table if not exists thread_member (
				root text not null,
				agent text not null,
				at text not null,
				primary key (root, agent)
			);
			create index if not exists thread_member_agent on thread_member (agent);
			-- Each favour one agent asked of another with pass_note
			-- (worker/crew/favours.ts, docs/favours.md). root is the note, in place
			-- or as a reply in the thread parent; the replies are in
			-- thread:<root>, and the helper's conversation is favour:<root>.
			-- asker_run is the asker's conversation that passed the note. state:
			-- open, closed or refused. turn: the side whose run it waits on, woken
			-- by turn_message; posted: that side has posted since.
			create table if not exists favour (
				root text primary key,
				place text not null,
				parent text,
				asker text not null,
				asker_run text not null,
				helper text not null,
				at text not null,
				state text not null,
				closed_by text,
				closed_at text,
				turn text,
				turn_message text,
				posted integer not null default 0,
				replies integer not null default 0,
				thread_closed integer not null default 0
			);
			create index if not exists favour_parent on favour (parent);
			create index if not exists favour_place on favour (place);
			create index if not exists favour_turn on favour (turn_message)
				where turn is not null;
			-- Each weekly meeting the admin holds with the coach
			-- (worker/crew/weekly-plan.ts): in a thread in its room (thread, the
			-- root), or in the room itself (null). brief_at is the brief it
			-- follows; briefed_at is when a briefing first carried its section.
			create table if not exists meeting_session (
				id integer primary key autoincrement,
				brief_at text not null,
				thread text,
				at text not null,
				briefed_at text,
				ended_at text
			);
			-- The admin's weekly settings beyond the synced state, one row: the
			-- cap on open milestones and epics.
			create table if not exists weekly_setting (
				id integer primary key check (id = 1),
				cap integer,
				updated_at text not null
			);
			create table if not exists schema_version (version integer not null);
		`
		const version =
			this.sql<{ version: number }>`select version from schema_version`[0]
				?.version ?? 0
		// Append only: a migration's position is the schema version it brings
		// the room to, and the room runs each one once.
		const migrations = [
			() => this.migrateToRooms(),
			() => this.moveSitrepIntoDocuments(),
			() => this.renameAgentsToSeats(),
			() => this.addRoomChartersAndOtherViews(),
			() => this.addSideThreads(),
			() => this.addMessageImages(),
			() => this.addEditRuns(),
			() => this.indexThreadRuns(),
			() => this.addSketchImageIds(),
			() => this.addRunErrors(),
			() => this.addGithubLines(),
			() => this.seedSunloProject(),
			() => this.moveCommonRoomToSunlo(),
			() => this.giveEachAgentItsRoom(),
			() => this.addAnswerLinks(),
			() => this.keyGithubLogByProject(),
			() => this.scopeFeedbackByProject(),
			() => this.connectSeededProject(),
			() => this.keyRunsByConversation(),
			() => this.addConversationKeys(),
			() => this.addTurnConversations(),
			() => this.foldThreads(),
			() =>
				this.ctx.storage.transactionSync(() =>
					addThreadMembers(this.sql.bind(this))
				),
			() =>
				this.ctx.storage.transactionSync(() =>
					keyTurnsByAgent(this.sql.bind(this))
				),
			() =>
				this.ctx.storage.transactionSync(() =>
					moveFavoursOutOfThreads(
						this.sql.bind(this),
						(table) => this.tableColumns(table),
						now()
					)
				),
			() =>
				this.ctx.storage.transactionSync(() =>
					addThreadBriefs(this.sql.bind(this), (table) =>
						this.tableColumns(table)
					)
				),
			() =>
				this.ctx.storage.transactionSync(() =>
					addThreadItems(this.sql.bind(this), (table) =>
						this.tableColumns(table)
					)
				),
		]
		if (version < migrations.length) {
			for (const migrate of migrations.slice(version)) migrate()
			this.sql`delete from schema_version`
			this
				.sql`insert into schema_version (version) values (${migrations.length})`
		}
		seedRituals(this.sql.bind(this), now())
		parkStranded(this.sql.bind(this))
	}

	// The room served one app, named in wrangler.jsonc, before it kept
	// projects. Its GitHub log and its documents are that app's.
	private seedSunloProject() {
		this.sql`
			insert or ignore into project (key, name, repo, url, description, created_at)
			values ('sunlo', 'Sunlo', 'mhsnook/sunlo', 'https://sunlo.app', ${SUNLO_DESCRIPTION}, ${now()})`
	}

	// Feedback triage was keyed by the id of a row in Sunlo's database, so
	// every existing row is Sunlo's. One transaction, as below.
	private scopeFeedbackByProject() {
		this.ctx.storage.transactionSync(() =>
			scopeFeedbackByProject(this.sql.bind(this), 'sunlo')
		)
	}

	// One transaction, so a failure leaves the run tables as they were for
	// the next start to try again.
	private keyRunsByConversation() {
		this.ctx.storage.transactionSync(() =>
			keyRunsByConversation(this.sql.bind(this), (table) =>
				this.tableColumns(table)
			)
		)
	}

	private addConversationKeys() {
		addConversationKeys(this.sql.bind(this), (table) =>
			this.tableColumns(table)
		)
	}

	// One transaction, so a failure leaves both thread models as they were
	// for the next start to try again.
	private foldThreads() {
		this.ctx.storage.transactionSync(() =>
			foldThreads(this.sql.bind(this), (table) => this.tableColumns(table))
		)
	}

	private addTurnConversations() {
		addTurnConversations(this.sql.bind(this), (table) =>
			this.tableColumns(table)
		)
	}

	// The one HYPERDRIVE binding read the seeded project's database.
	private connectSeededProject() {
		connectSeededProject(this.sql.bind(this), now())
	}

	// The GitHub log held one repository, and a project one `repo`. One
	// transaction, so a failure leaves the old tables whole for the next
	// start to try again.
	private keyGithubLogByProject() {
		this.ctx.storage.transactionSync(() => {
			keyGithubLogByProject(
				this.sql.bind(this),
				(table) => this.tableColumns(table),
				this.ctx.storage.kv.get<string>(GITHUB_CHECKED_AT) ?? null
			)
			this.ctx.storage.kv.delete(GITHUB_CHECKED_AT)
		})
	}

	// There was one shared room, the Common Room, at the place "room". What
	// was said there was about Sunlo, so it becomes Sunlo's room.
	private moveCommonRoomToSunlo() {
		this.renamePlace('room', projectPlace('sunlo'))
	}

	// There was a room per subject, Command and Product, each with a principal
	// and an associate. Each agent now has a room of its own, under its own
	// key: a subject's room becomes its principal's, with everything said
	// there, and its associate starts an empty one.
	private giveEachAgentItsRoom() {
		const principals = {
			command: 'command-1',
			product: 'product-1',
			library: 'library-1',
			learnership: 'learnership-1',
		} as const
		const associates = { command: 'command-2', product: 'product-2' } as const
		for (const [room, principal] of Object.entries(principals)) {
			this.renamePlace(`room:${room}`, placeOf(principal))
			this.sql`update charter set room = ${principal} where room = ${room}`
			this.sql`update document set room = ${principal} where room = ${room}`
			this
				.sql`update feedback_triage set room = ${principal} where room = ${room}`
		}
		for (const [room, associate] of Object.entries(associates)) {
			const principal = principals[room as keyof typeof associates]
			// A document goes with whoever started it, so the associate can
			// still write the ones it kept. The ones every room started with
			// stay: the code reads the Situation Report from the first officer.
			this.sql`
				update document set room = ${associate}
				where room = ${principal}
					and name not in (select value from json_each(${JSON.stringify(startingDocuments.map((doc) => doc.name))}))
					and id in (
						select document from document_revision
						where revision = 1 and by = ${associate})`
			// The charter is what the admin told the room, so both keep it.
			this.sql`
				insert into charter (room, kind, text, why, status, at, kept_at)
				select ${associate}, kind, text, why, status, at, kept_at
				from charter where room = ${principal} and status = 'kept'`
		}
	}

	// State saved before the open-card counts existed lacks them, state saved
	// before the seat keys holds statuses under the old keys, and state saved
	// before the counts were by place counts cards under room keys.
	onStart() {
		const saved: Partial<RoomStateType> = this.state
		const stale = Object.keys(this.state.statuses).some(
			(key) => !isCrewKey(key)
		)
		const oldRooms = Object.keys(saved.openCards ?? {}).some(
			(place) => !isSharedPlace(place) && !roomOfPlace(place)
		)
		for (const turn of this.sql<{
			submission: string
			agent: CrewKey
			message_id: string
			conversation: RunKey
		}>`
			select submission, agent, message_id, conversation from dm_turn
			where done = 0 and submission is not null`) {
			void this.relayDm({
				agent: turn.agent,
				messageId: turn.message_id,
				submission: turn.submission,
				run: turn.conversation,
			})
		}
		if (!saved.openCards || stale || oldRooms) {
			this.setState({
				statuses: Object.fromEntries(
					Object.entries(this.state.statuses).filter(([key]) => isCrewKey(key))
				),
				weekly: this.state.weekly,
				openCards: this.countOpenCards(),
			})
		}
		return Promise.resolve()
	}

	// The room before there were subject rooms: the Enterprise thread
	// ("bridge"), cards from 1:1 chats ("dm"), agents under their old keys,
	// and Monitor and Moderator, who are gone. Each step finds nothing to
	// change once it has run, so a second run does no harm.
	private migrateToRooms() {
		this.sql`
			create table if not exists situation_report (
				id integer primary key check (id = 1),
				text text not null,
				by text not null,
				by_name text not null,
				at text not null
			)`
		const columns = new Set(
			this.sql<{ name: string }>`
				select name from pragma_table_info('message')`.map((c) => c.name)
		)
		if (!columns.has('parent')) {
			this.sql`alter table message add column parent text`
		}
		if (columns.has('conversation')) {
			this.sql`alter table message drop column conversation`
		}
		this.mergeSitrepIntoOneReport()
		this.renameAgentsToSeats()
		for (const [from, to] of Object.entries(OLD_AGENT_KEYS)) {
			this.sql`
				update situation_report set by = ${to}, by_name = ${displayName(to)}
				where by = ${from}`
		}
		this.renamePlace('bridge', 'room:command')
		const dmAuthors = this.sql<{ author: string }>`
			select distinct author from message where place = 'dm'`
		for (const { author } of dmAuthors) {
			const place = isCrewKey(author) ? OLD_ROOM_OF[author] : 'room'
			this.sql`
				update message set place = ${place}
				where place = 'dm' and author = ${author}`
		}
	}

	// The Situation Report kept a line per agent and track; now it is one
	// document. The first officer's note opens it, then each room's lines
	// follow under the room's name. Monitor's and Moderator's lines have no
	// room and go. Runs before the agents are renamed, which fixes the credit
	// after.
	private mergeSitrepIntoOneReport() {
		const old = this.sql<{ name: string }>`
			select name from sqlite_master where type = 'table' and name = 'sitrep'`
		if (!old.length) return
		const rows = this.sql<SitrepTrackRow>`select * from sitrep order by at`
		const roomOfOldAgent = (agent: string) => {
			const key = OLD_AGENT_KEYS[agent]
			return key ? roomOf(key) : null
		}
		const firstOfficer = (agent: string) =>
			OLD_AGENT_KEYS[agent] === 'command-1'
		const note = rows.find((row) => firstOfficer(row.agent))?.text
		const sections = roomKeys.flatMap((room) => {
			const lines = rows.filter(
				(row) => !firstOfficer(row.agent) && roomOfOldAgent(row.agent) === room
			)
			return lines.length
				? [
						`**${roomNames[room]}**\n${lines.map((row) => `- ${row.track}: ${row.text}`).join('\n')}`,
					]
				: []
		})
		const text = [note, ...sections].filter(Boolean).join('\n\n')
		const latest = rows.at(-1)
		const exists = this.sql`select 1 from situation_report`
		if (text && latest && !exists.length) {
			this.sql`
				insert into situation_report (id, text, by, by_name, at)
				values (1, ${text}, ${latest.by}, ${latest.by_name}, ${latest.at})`
		}
		this.sql`drop table sitrep`
	}

	// Every room keeps a charter now; the entries so far are the Command
	// room's. Messages gain an associate's other view, and the admin's pick.
	private addRoomChartersAndOtherViews() {
		if (!this.tableColumns('charter').has('room')) {
			this
				.sql`alter table charter add column room text not null default 'command'`
		}
		const message = this.tableColumns('message')
		if (!message.has('other_view_of')) {
			this.sql`alter table message add column other_view_of text`
		}
		if (!message.has('pick')) this.sql`alter table message add column pick text`
	}

	// A side-thread's first message records who was asked, when the thread
	// closed, and when the helper's current run in it started.
	private addSideThreads() {
		const message = this.tableColumns('message')
		if (!message.has('thread_with')) {
			this.sql`alter table message add column thread_with text`
		}
		if (!message.has('thread_closed_at')) {
			this.sql`alter table message add column thread_closed_at text`
		}
		if (!message.has('thread_run_at')) {
			this.sql`alter table message add column thread_run_at text`
		}
		this.sql`
			create index if not exists message_parent on message (parent)
			where parent is not null`
	}

	private addMessageImages() {
		if (!this.tableColumns('message').has('images')) {
			this.sql`alter table message add column images text`
		}
	}

	// An agent's side-thread run can overlap its main run, so each edit
	// records the run that made it: the thread's first message id, or null
	// for the main run.
	private addEditRuns() {
		if (!this.tableColumns('edit_log').has('run')) {
			this.sql`alter table edit_log add column run text`
		}
	}

	private indexThreadRuns() {
		this.sql`
			create index if not exists message_thread_run on message (thread_with)
			where thread_run_at is not null`
	}

	// A sketch's picture, copied into the image table the first time the
	// painter takes it as a reference.
	private addSketchImageIds() {
		if (!this.tableColumns('sketch').has('image_id')) {
			this.sql`alter table sketch add column image_id integer`
		}
	}

	private addRunErrors() {
		if (!this.tableColumns('run').has('error')) {
			this.sql`alter table run add column error text`
		}
	}

	// An agent's message in a shared room names the admin's message whose run
	// posted it, so the answers to one message can be found.
	private addAnswerLinks() {
		if (!this.tableColumns('message').has('woken_by')) {
			this.sql`alter table message add column woken_by text`
		}
		this.sql`
			create index if not exists message_woken_by on message (woken_by)
			where woken_by is not null`
	}

	private addGithubLines() {
		if (!this.tableColumns('message').has('github')) {
			this.sql`alter table message add column github text`
		}
	}

	private renameAgentsToSeats() {
		for (const [from, to] of Object.entries(OLD_AGENT_KEYS)) {
			this.renameAgent(from, to)
		}
	}

	// Moves everything an agent owns, wrote or was routed to onto a new key.
	private renameAgent(from: string, to: CrewKey) {
		const name = displayName(to)
		const [oldKey, newKey] = [JSON.stringify(from), JSON.stringify(to)]
		const quoted = `%${oldKey}%`
		this.sql`
			update message set author = ${to}, author_name = ${name}
			where author = ${from}`
		this.sql`
			update message set
				routing = replace(routing, ${oldKey}, ${newKey}),
				corrected = replace(corrected, ${oldKey}, ${newKey})
			where routing like ${quoted} or corrected like ${quoted}`
		this.sql`
			update clef_decision set
				predicted = replace(predicted, ${oldKey}, ${newKey}),
				final = replace(final, ${oldKey}, ${newKey}),
				corrected = replace(corrected, ${oldKey}, ${newKey}),
				outcomes = replace(outcomes, ${oldKey}, ${newKey})
			where predicted like ${quoted} or final like ${quoted}
				or corrected like ${quoted} or outcomes like ${quoted}`
		this.sql`update todo set agent = ${to} where agent = ${from}`
		this.sql`update memory set agent = ${to} where agent = ${from}`
		this.sql`update open_item set agent = ${to} where agent = ${from}`
		this.sql`update edit_log set agent = ${to} where agent = ${from}`
		this
			.sql`update or replace run_message set agent = ${to} where agent = ${from}`
		this.sql`update or replace cursor set agent = ${to} where agent = ${from}`
		this.sql`
			update document_revision set by = ${to}, by_name = ${name}
			where by = ${from}`
	}

	// The rooms' starting documents, and the Situation Report's one row as
	// the first revision of its document.
	private moveSitrepIntoDocuments() {
		for (const { room, name } of startingDocuments) {
			this
				.sql`insert or ignore into document (room, name) values (${room}, ${name})`
		}
		const row = this.sql<SitrepRow>`select * from situation_report`[0]
		// This migration predates the agents' own rooms; a later one renames
		// the room.
		const sitrep = this.findDocument('command' as RoomKey, SITREP)
		if (row && sitrep?.revision === 0) {
			this.sql`
				insert into document_revision (document, revision, text, summary, by, by_name, at)
				values (${sitrep.id}, 1, ${row.text}, '', ${row.by}, ${row.by_name}, ${row.at})`
			this.sql`update document set revision = 1 where id = ${sitrep.id}`
		}
		this.sql`drop table situation_report`
	}

	private renamePlace(from: string, to: string) {
		this.sql`update message set place = ${to} where place = ${from}`
		this.sql`update or replace cursor set place = ${to} where place = ${from}`
		this.sql`update or replace seen set place = ${to} where place = ${from}`
	}

	// ---- The timelines ------------------------------------------------------

	// A shared room, with the room's synced state.
	// `origin` is the one the admin opened the app on (setPublicOrigin).
	snapshot(
		uid: string,
		origin: string,
		place: SharedPlaceType
	): RoomSnapshotType {
		this.setPublicOrigin(origin)
		return {
			...this.state,
			messages: this.latestRows(place, SNAPSHOT_MESSAGES).map(toMessage),
			seenAt: this.seenAt(uid, place),
		}
	}

	// The shared rooms there are now, with the name agents read for each.
	sharedRooms(): Array<{ place: SharedPlaceType; name: string }> {
		return [
			{ place: READY_ROOM, name: 'The Ready Room' },
			...this.projects().map((project) => ({
				place: projectPlace(project.key),
				name: `The ${project.name} room`,
			})),
		]
	}

	agentRoom(uid: string, room: RoomKey): AgentRoomType {
		const place = placeOf(room)
		return {
			messages: this.latestRows(place, SNAPSHOT_MESSAGES).map(toMessage),
			seenAt: this.seenAt(uid, place),
		}
	}

	// The threads list (ThreadsSchema). `opened` are threads the admin opened
	// by a link, listed however long ago they closed.
	threads(uid: string, opened: ReadonlyArray<string> = []): ThreadsType {
		const places = [
			...roomKeys.map(placeOf),
			...this.sharedRooms().map((shared) => shared.place),
		]
		// A thread shows under its first message, so one whose first message
		// is still on its room's first page stays listed however long ago it
		// closed, as does one whose card still waits.
		const keep = places.flatMap((place) =>
			this.sql<{ id: string }>`
				select id from message where place = ${place}
				order by at desc, id desc limit ${SNAPSHOT_MESSAGES}`
				.map((row) => row.id)
				.concat(
					this.openCards(place).flatMap((card) =>
						card.parent ? [card.parent] : []
					)
				)
		)
		const sql = this.sql.bind(this)
		const threads = shownThreadRows(sql, closedSince(), [
			...keep,
			...opened,
		]).flatMap((row) => {
			const thread = this.toThread(row, uid)
			return thread ? [thread] : []
		})
		// A favour asked in a thread shows under its note there, for as long
		// as that thread is listed.
		const favours = shownFavourRows(
			sql,
			closedSince(),
			keep,
			threads.map((thread) => thread.root.id)
		).flatMap((row) => {
			const favour = this.toFavour(row, uid)
			return favour ? [favour] : []
		})
		const replies: Record<string, Array<CrewMessageType>> = Object.fromEntries(
			[...threads, ...favours].map((one) => [one.root.id, []])
		)
		for (const row of this.sql<MessageRow>`
			select * from message
			where parent in (select value from json_each(${JSON.stringify(Object.keys(replies))}))
			order by at, id`) {
			replies[row.parent!]?.push(toMessage(row))
		}
		return { threads, favours, replies }
	}

	command(): CommandType {
		const sql = this.sql.bind(this)
		return {
			meetingStartedAt: this.meetingStartedAt(),
			meetingThread: this.meetingThread(),
			cap: readCap(sql),
			waitingBriefs: waitingBriefs(sql),
		}
	}

	// The open thread this week's meeting is held in, while it is due.
	private meetingThread() {
		const sql = this.sql.bind(this)
		const { briefAt } = this.weekly()
		if (!this.meetingStartedAt() || !briefAt) return null
		const thread = sessionOfBrief(sql, briefAt)?.thread
		return thread && !threadRow(sql, thread)?.closed_at ? thread : null
	}

	markSeen(uid: string, place: MessagePlaceType) {
		this.sql`
			insert into seen (uid, place, at)
			values (${uid}, ${place}, ${now()})
			on conflict (uid, place) do update set at = excluded.at`
	}

	// Cloudflare's Clef decision model decides between waking agents and
	// leaving the message in the room. It learns from every correction the
	// admin makes. An @everyone also wakes anyone it @mentions by name,
	// whatever CLEF says. Null when CLEF fails.
	private async classify(
		text: string,
		place: MessagePlaceType | null
	): Promise<RoutingType | null> {
		const everyone = mentionsEveryone(text)
		const decided = await this.askClef(
			text,
			everyone,
			everyone || !place ? null : this.lastSpeaker(place)
		)
		return everyone && decided
			? everyoneTo([...decided.agents, ...mentionedCrew(text)], 'model')
			: decided
	}

	// The started agent that wrote last in `place`, whom CLEF's "reply"
	// wakes. A thread's first message counts, so a thread started from an
	// agent's message replies to that agent.
	private lastSpeaker(place: MessagePlaceType): CrewKey | null {
		const speaker = (where: MessagePlaceType) =>
			this.sql<{ author: string }>`
				select author from message
				where place = ${where} and receipt = 0
					and author in (select value from json_each(${CREW_KEYS}))
				order by at desc, id desc limit 1`[0]?.author
		const root = threadRootOf(place)
		return activeAgent(
			speaker(place) ?? (root ? this.messageById(root)?.author : undefined)
		)
	}

	private async askClef(
		text: string,
		everyone: boolean,
		lastSpeaker: CrewKey | null
	): Promise<RoutingType | null> {
		const examples = clefExamples(this.sql.bind(this))
		try {
			const model = this.env.CLEF_MODEL
			const reply =
				this.env.CREW_FAUX_MODEL === 'on'
					? await fauxClefReply(text)
					: await this.env.AI.run(
							model,
							clefRequest(
								model.split('/').at(-1) ?? model,
								text,
								activeCrew,
								examples,
								everyone,
								lastSpeaker
							),
							{ gateway: { id: this.env.AI_GATEWAY_ID } }
						)
			return readClefReply(reply, activeCrew, everyone, lastSpeaker)
		} catch (error) {
			console.error('CLEF could not classify a message', error)
			return null
		}
	}

	// The admin writing in a shared room.
	async postFromAdmin(input: {
		place: SharedPlaceType
		uid: string
		name: string
		body: string
		images: Array<MessageImageType>
		// The place the admin picked from the chip before sending, if any.
		routing: RoutingType | null
	}): Promise<{ message: CrewMessageType; wake: Array<Wake> }> {
		const { text, predicted, routing } = await this.routeAdmin(
			input,
			input.place
		)
		const author = adminAuthor(input.uid)
		const stacked = routing.agents.length
			? this.stackedBodies(author, input.place)
			: []
		const message = this.insert({
			author,
			authorName: input.name,
			body: input.body,
			images: input.images,
			routing,
			card: null,
			place: input.place,
		})
		this.recordClef(message, { text, predicted, routing })
		const body = [...stacked, text].join('\n')
		const wake = wakesFor(routing.agents, {
			body,
			messageId: message.id,
			place: input.place,
		})
		return { message, wake }
	}

	// Where the admin's message in a shared room, or in a thread there, goes:
	// "..." stacks it, else the admin's pick from the chip, else an @mention,
	// else CLEF. CLEF is asked even when the admin picked, so the pick is a
	// label, but the message does not wait for it.
	private async routeAdmin(
		input: {
			body: string
			images: Array<MessageImageType>
			routing: RoutingType | null
		},
		// Null for a thread's first message, which nothing came before.
		place: MessagePlaceType | null
	): Promise<AdminRouting> {
		const fixed = fixedRouting(input.body)
		const text = withImageLines(input.body, input.images)
		const picked =
			input.routing && fixed?.kind !== 'stack' ? sanitize(input.routing) : null
		if (fixed) return { text, predicted: fixed, routing: picked ?? fixed }
		// Asked before recordClef logs the pick, which would otherwise be among
		// the examples CLEF is given.
		const predicted = this.classify(text, place)
		if (picked) return { text, predicted, routing: picked }
		// When CLEF fails, only agents an @everyone also names wake, so a
		// failure costs a reply, never a surprise run.
		const routing =
			(await predicted) ??
			everyoneTo(mentionsEveryone(text) ? mentionedCrew(text) : [], 'model')
		return { text, predicted: routing, routing }
	}

	private recordClef(
		message: CrewMessageType,
		{ text, predicted, routing }: AdminRouting
	) {
		const sql = this.sql.bind(this)
		const late = predicted instanceof Promise
		logDecision(sql, {
			messageId: message.id,
			text,
			predicted: late ? null : predicted,
			routing,
			at: message.at,
		})
		if (!late) return
		this.ctx.waitUntil(
			predicted.then((label) => {
				if (label) logPrediction(sql, message.id, label)
			})
		)
	}

	// The admin writing in an agent's own room. It wakes that agent and
	// nobody else. A trailing "..." waits for the next message, as in a
	// shared room.
	postToRoom(input: {
		uid: string
		name: string
		room: RoomKey
		body: string
		images: Array<MessageImageType>
	}): { message: CrewMessageType; wake: Array<Wake> } {
		const place = placeOf(input.room)
		const author = adminAuthor(input.uid)
		const routing =
			fixedRouting(input.body, [input.room]) ?? routeTo([input.room], 'rule')
		const stacked = routing.agents.length
			? this.stackedBodies(author, place)
			: []
		const message = this.insert({
			author,
			authorName: input.name,
			body: input.body,
			images: input.images,
			routing,
			card: null,
			place,
		})
		const body = [...stacked, withImageLines(input.body, input.images)].join(
			'\n'
		)
		const wake = wakesFor(routing.agents, {
			body,
			messageId: message.id,
			place,
		})
		return { message, wake }
	}

	// The admin says, after sending, where a shared room's message should have
	// gone. The correction becomes a CLEF label, and agents it names that the
	// message and earlier corrections did not wake are woken now.
	correct(input: {
		messageId: string
		uid: string
		routing: RoutingType
	}):
		| { ok: true; message: CrewMessageType; wake: Array<Wake> }
		| { ok: false; status: 404; error: string } {
		const row = this.sql<MessageRow>`
			select * from message
			where id = ${input.messageId} and author = ${adminAuthor(input.uid)}`[0]
		const thread = row ? this.threadRoutedIn(row) : null
		const room = row && isSharedPlace(row.place) ? row.place : null
		if (!row?.routing || !(room || thread)) {
			return {
				ok: false,
				status: 404,
				error: 'You sent no message with that id in a shared room',
			}
		}
		const original = toMessage(row)
		const woken = new Set([
			...(original.routing?.agents ?? []),
			...(original.corrected?.agents ?? []),
		])
		const corrected = sanitize({ ...input.routing, by: 'you' })
		this.sql`
			update message set corrected = ${JSON.stringify(corrected)}
			where id = ${row.id}`
		logCorrection(this.sql.bind(this), row.id, corrected)
		const message = { ...original, corrected }
		this.push({ type: 'message', message })
		const fresh = corrected.agents.filter((agent) => !woken.has(agent))
		const body = withImageLines(original.body, original.images)
		const wake = thread
			? thread.closed_at
				? []
				: this.wakeMembers(thread, fresh, row.id, body, true)
			: room
				? wakesFor(fresh, { body, messageId: row.id, place: room })
				: []
		return { ok: true, message, wake }
	}

	// The shared room's thread the admin's message was routed in: a reply in
	// it, or the first message of a thread composed there. A thread started
	// from a message leaves that message's routing to the room.
	private threadRoutedIn(row: Pick<MessageRow, 'id' | 'parent'>) {
		const thread = threadRow(this.sql.bind(this), row.parent ?? row.id)
		return thread &&
			routesThroughClef(thread) &&
			(row.parent !== null || thread.kind === 'compose')
			? thread
			: null
	}

	// An agent posts in a shared room or in its own room. Its @mentions wake
	// agents in a shared room only: its own room is between it and the admin.
	postFromAgent(input: {
		agent: CrewKey
		body: string
		card: CardType | null
		place: PlaceType
		// The run that posts. Only a main run's post can answer the admin,
		// since run_message holds the main run's messages alone.
		run?: RunKey
	}): { message: CrewMessageType; wake: Array<Wake> } {
		const woken =
			input.run !== undefined && rootOfRun(input.run) === null
				? this.wokenBy(input.agent, input.place, input.run)
				: null
		// Several messages that joined one run leave which one a post answers
		// a guess, so a post is labelled, and moves, only when the run had
		// the one message.
		const asked = woken?.sole ? woken.id : null
		const into = this.answerThread(asked)
		const at: RunPlace = into
			? { place: threadPlace(into.root), parent: into.root }
			: { place: input.place, parent: null }
		const message = this.insert({
			author: input.agent,
			authorName: displayName(input.agent),
			body: input.body,
			routing: null,
			card: input.card,
			...at,
			run: input.run ?? null,
			wokenBy: asked,
		})
		if (into) this.joinThread(into, input.agent)
		if (input.card) {
			this.push({ type: 'workspace', agent: input.agent })
			this.openCardsChanged()
		}
		const wake = this.mentionWakes(
			input.agent,
			input.body,
			message.id,
			at,
			into
		)
		return { message, wake }
	}

	// The open thread started from the admin's message `asked`, which the
	// answers to that message follow, posted before it started or after.
	private answerThread(asked: string | null) {
		const row = asked ? threadRow(this.sql.bind(this), asked) : null
		return row?.kind === 'message' && !row.closed_at ? row : null
	}

	private joinThread(row: ThreadRow, agent: CrewKey) {
		if (addMember(this.sql.bind(this), row.root, agent, now())) {
			this.push({ type: 'thread', thread: this.toThread(row, null)! })
		}
	}

	// A thread starts from a message: the answers to it already posted in
	// its room move into the thread, so the work is in one place, and a reply
	// still streaming shows there from now on (replyPlace).
	private moveAnswers(row: ThreadRow) {
		const moved = this.sql<MessageRow>`
			update message set place = ${threadPlace(row.root)}, parent = ${row.root}
			where woken_by = ${row.root} and place = ${row.place}
				and id not in (select root from thread)
			returning *`.map(toMessage)
		if (moved.length) {
			this.push({ type: 'moved', from: row.place, messages: moved })
		}
		const answering = this.sql<{ agent: string }>`
			select agent from dm_turn
			where message_id = ${row.root} and done = 0`.map((turn) => turn.agent)
		for (const author of new Set([
			...moved.map((message) => message.author),
			...answering,
		])) {
			if (isCrewKey(author)) this.joinThread(row, author)
		}
		for (const live of this.dmLive.values()) {
			if (live.messageId !== row.root) continue
			this.push({
				type: 'delta',
				agent: live.agent,
				messageId: live.messageId,
				place: row.place,
				text: null,
			})
			this.dmPushTimer ??= setTimeout(() => this.pushDmLive(), DM_PUSH_MS)
		}
	}

	// The started agents `author` @mentions in `body`, as many as the hourly
	// limit on agents waking each other still allows. Those it refuses are
	// named in a line where the mention was written (`at`).
	private mentionedToWake(author: CrewKey, body: string, at: RunPlace) {
		const mentioned = mentionedCrew(body).filter(
			(agent) => agent !== author && crew[agent].active
		)
		const woken = mentioned.filter(() => this.takeAgentWake())
		const refused = mentioned.filter((agent) => !woken.includes(agent))
		if (refused.length) this.noteWakeRefused(author, refused, at)
		return woken
	}

	// The hourly limit kept `author` from waking `refused`, which the admin
	// sees in the timeline as well as the agent, so nobody waits on an
	// answer that is not coming.
	private noteWakeRefused(
		author: CrewKey,
		refused: ReadonlyArray<CrewKey>,
		at: RunPlace
	) {
		this.insert({
			author,
			authorName: displayName(author),
			body: `${displayName(author)} could not wake ${crewNames(refused)}: the crew has woken each other too often this hour. Write to them yourself, or try later.`,
			routing: null,
			card: null,
			place: at.place,
			parent: at.parent,
			receipt: true,
		})
	}

	// The admin's message in `place` that the agent's current main run is
	// answering: the earliest it received there that the agent has not
	// answered yet, else the latest, when several joined one run (`sole`
	// false).
	private wokenBy(agent: CrewKey, place: PlaceType, run: RunKey) {
		const asked = this.sql<{ id: string; answered: number }>`
			select message.id, exists (
				select 1 from message as answer
				where answer.woken_by = message.id and answer.author = ${agent}
			) as answered
			from run_message
			join message on message.id = run_message.message_id
			where run_message.agent = ${agent}
				and run_message.conversation = ${run}
				and message.place = ${place}
				and message.author like 'admin:%'
			order by message.at`
		return { id: answering(asked), sole: asked.length === 1 }
	}

	// The admin liked one of the answers two or more agents posted to their
	// message, changed which, or took it back (`answer` null). Every agent
	// that answered hears it on its next run, without waking.
	pickAnswer(input: {
		messageId: string
		answer: string | null
		why: string | null
		name: string
	}):
		| { ok: true; message: CrewMessageType }
		| { ok: false; status: 404 | 409; error: string } {
		const question = this.messageById(input.messageId)
		if (!question || !isSharedPlace(question.place)) {
			return { ok: false, status: 404, error: 'No such message' }
		}
		const answers = sideBySideAnswers(
			question,
			this.sql<MessageRow>`
				select * from message where woken_by = ${question.id}
				order by at`.map(toMessage)
		)
		if (!answers) {
			return {
				ok: false,
				status: 409,
				error: 'Fewer than two agents answered this message',
			}
		}
		if (input.answer && !answers.some((a) => a.id === input.answer)) {
			return {
				ok: false,
				status: 404,
				error: 'That is not one of the answers to this message',
			}
		}
		const previous = question.pick
		const unchanged = input.answer
			? previous?.answer === input.answer && previous.why === input.why
			: !previous
		if (unchanged) return { ok: true, message: question }
		const next = input.answer
			? { answer: input.answer, by: input.name, at: now(), why: input.why }
			: null
		this.sql`
			update message set pick = ${next ? JSON.stringify(next) : null}
			where id = ${question.id}`
		const room =
			this.sharedRooms().find((shared) => shared.place === question.place)
				?.name ?? 'a shared room'
		const notes = pickNotes(
			{
				question,
				answers,
				room: room.replace(/^The /, 'the '),
				previous,
				next,
			},
			(agent, note) =>
				this.sql`
					delete from admin_change where agent = ${agent} and what = ${note}
					returning id`.length > 0
		)
		for (const { agent, note } of notes) {
			this.adminChanged(agent, note, sharedRun(question.place))
		}
		const message = { ...question, pick: next }
		this.push({ type: 'message', message })
		return { ok: true, message }
	}

	// ---- Threads (worker/crew/threads.ts) --------------------------------

	// An agent asks another for a small favour with a note where it is
	// talking (worker/crew/favours.ts). The helper runs in the favour's own
	// conversation and sees only the note and the replies, so the note has
	// to stand alone. A note the wake limit refuses stays, as a refused
	// favour, so the room shows what was not asked.
	passNote(input: {
		asker: CrewKey
		helper: CrewKey
		body: string
		// The asker's conversation, which hears the replies.
		run: RunKey
	}):
		| { ok: true; message: CrewMessageType; wake: Array<Wake> }
		| { ok: false; error: string } {
		const { asker, helper } = input
		const sql = this.sql.bind(this)
		if (helper === asker) {
			return { ok: false, error: 'Pass the note to someone else.' }
		}
		if (favourOfRun(input.run)) {
			return {
				ok: false,
				error: 'Finish this favour before you ask anyone else for one.',
			}
		}
		if (!crew[helper].active) {
			return {
				ok: false,
				error: `${displayName(helper)} has not started yet, so nobody would answer.`,
			}
		}
		// The note is where the asker is talking: in its room, or in the thread
		// its run is in, which places the favour in that thread's room.
		const at = this.runPlace(asker, input.run)
		const asking = at.parent ? threadRow(sql, at.parent) : null
		if (asking?.closed_at) {
			return {
				ok: false,
				error:
					'The admin closed this thread, so nobody would hear the answer here.',
			}
		}
		const refused = !this.takeAgentWake()
		const message = this.insert({
			author: asker,
			authorName: displayName(asker),
			body: input.body,
			routing: null,
			card: null,
			place: at.place,
			parent: at.parent,
			run: input.run,
		})
		const row = {
			root: message.id,
			place: at.parent
				? (asking?.place ?? placeOf(roomOf(asker)))
				: (at.place as PlaceType),
			parent: at.parent,
			asker,
			asker_run: input.run,
			helper,
			at: message.at,
		}
		this.pushFavourRow(insertFavour(sql, row, askedFavour(refused)))
		if (refused) {
			return {
				ok: false,
				error:
					'The crew has woken each other too often this hour, so your note was not passed. Ask in the Ready Room instead, or try later.',
			}
		}
		return {
			ok: true,
			message,
			wake: [
				{
					agent: helper,
					body: `${displayName(asker)} asks you a favour: ${input.body}`,
					messageId: message.id,
					place: row.place,
					favour: { root: message.id, to: 'helper', run: input.run },
				},
			],
		}
	}

	// A post in a favour by one of its two agents: reply_to_favour, or
	// post_to_room in the helper's run. Nobody is woken until the poster's
	// run ends (endFavourTurns). With no favour named, it is the run's own,
	// or the one whose reply the run received.
	postInFavour(input: {
		agent: CrewKey
		// Null for the favour the run is in.
		root: string | null
		body: string
		close: boolean
		run: RunKey
	}):
		| {
				ok: true
				message: CrewMessageType
				wake: Array<Wake>
				closed: boolean
		  }
		| { ok: false; error: string } {
		const sql = this.sql.bind(this)
		const asking = askerTurnsIn(sql, input.agent, input.run)
		const root =
			input.root ??
			favourOfRun(input.run) ??
			(asking.length === 1 ? asking[0].root : null)
		const row = root ? favourRow(sql, root) : null
		if (!row) {
			return {
				ok: false,
				error: root
					? 'There is no favour with that id.'
					: 'Name the favour to reply in, by the favour its <favour-reply> names.',
			}
		}
		const side: FavourSide | null =
			input.agent === row.helper
				? 'helper'
				: input.agent === row.asker
					? 'asker'
					: null
		if (!side) {
			return { ok: false, error: 'That favour is between two other agents.' }
		}
		const stepped = step(favourOf(row), {
			type: 'post',
			side,
			close: input.close,
		})
		if (!stepped.ok) return stepped
		const message = this.insertReply({
			author: input.agent,
			authorName: displayName(input.agent),
			root: row.root,
			body: input.body,
			run: input.run,
		})
		const saved = saveFavour(sql, row, stepped.favour, message.at)
		this.pushFavourRow(saved)
		return { ok: true, message, wake: [], closed: saved.state === 'closed' }
	}

	// The admin closes a favour from its chip.
	closeFavour(input: {
		uid: string
		root: string
	}):
		| { ok: true; favour: FavourType }
		| { ok: false; status: 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = favourRow(sql, input.root)
		if (!row) return { ok: false, status: 404, error: 'No such favour' }
		const stepped = step(favourOf(row), { type: 'adminClose' })
		if (!stepped.ok) return { ok: false, status: 409, error: stepped.error }
		const saved = saveFavour(sql, row, stepped.favour, now())
		this.pushFavourRow(saved)
		return { ok: true, favour: this.toFavour(saved, input.uid)! }
	}

	// The end of a run ends the turn of each favour it held: the turn whose
	// wake the run received (`run_message`), or in the favour's own
	// conversation a turn that waits on the admin's answer to a card, whose
	// delivery records no message. Before the run's messages are cleared.
	private endFavourTurns(
		agent: CrewKey,
		run: RunKey,
		failed = false
	): Array<Wake> {
		const sql = this.sql.bind(this)
		const own = favourOfRun(run)
		const helping = own ? favourRow(sql, own) : null
		const received = (message: string | null) =>
			message === null ||
			sql`
				select 1 from run_message
				where agent = ${agent} and conversation = ${run}
					and message_id = ${message}`.length > 0
		return [
			...(helping?.helper === agent &&
			helping.turn === 'helper' &&
			received(helping.turn_message)
				? this.stepFavour(helping, {
						type: 'turnEnded',
						side: 'helper',
						cardWaiting: this.openCards(threadPlace(helping.root)).length > 0,
					})
				: []),
			...askerTurnsIn(sql, agent, run).flatMap((row) =>
				this.endAskerTurn(row, failed)
			),
		]
	}

	// A wake that could not be delivered ends its turn as a failed run would.
	// The asker's reply, of a favour still open or not, waits for its next
	// run in the conversation that passed the note.
	favourWakeFailed(root: string, side: FavourSide): Array<Wake> {
		const row = favourRow(this.sql.bind(this), root)
		if (!row) return []
		if (side === 'asker') return this.endAskerTurn(row, true)
		return row.turn === 'helper'
			? this.stepFavour(row, { type: 'turnEnded', side, failed: true })
			: []
	}

	// What became of a card could not be delivered to the helper's run in a
	// favour: its `memory` hears it. The turn ends, unless a run there is
	// going or on its way, which will end it.
	favourReportFailed({ agent, body, run }: CardReport): Array<Wake> {
		const sql = this.sql.bind(this)
		const root = favourOfRun(run)
		const row = root ? favourRow(sql, root) : null
		if (!row) return []
		this.adminChanged(
			agent,
			`Your run could not hear this, so it waits here. ${body}`
		)
		const coming =
			row.turn_message !== null ||
			this.runStart(agent, run) !== null ||
			queuedConversations(sql, agent).includes(run)
		return row.turn === 'helper' && !coming
			? this.stepFavour(row, {
					type: 'turnEnded',
					side: 'helper',
					cardWaiting: this.openCards(threadPlace(row.root)).length > 0,
					failed: true,
				})
			: []
	}

	private endAskerTurn(row: FavourRow, failed: boolean): Array<Wake> {
		// A run that posted in the favour before failing heard the reply.
		const heard = row.turn === 'asker' && row.posted === 1
		if (failed && !heard) {
			this.adminChanged(
				row.asker,
				`Your run could not hear this, so it waits here. ${this.favourWake(row, row.closed_by, 'asker').body}`,
				row.thread_closed ? MAIN_RUN : row.asker_run
			)
		}
		return row.turn === 'asker'
			? this.stepFavour(row, { type: 'turnEnded', side: 'asker', failed })
			: []
	}

	private stepFavour(row: FavourRow, event: FavourEvent): Array<Wake> {
		const stepped = step(favourOf(row), event)
		if (!stepped.ok) return []
		const wake = stepped.wake
			? this.favourWake(row, stepped.favour.closedBy, stepped.wake)
			: null
		// A helper turn kept for a card waits on the admin's answer, which
		// arrives with no message id to match (endFavourTurns).
		const waitsOnAdmin =
			event.type === 'turnEnded' &&
			event.side === 'helper' &&
			stepped.favour.turn === 'helper'
		const saved = saveFavour(
			this.sql.bind(this),
			row,
			stepped.favour,
			now(),
			waitsOnAdmin ? null : wake?.messageId
		)
		this.pushFavourRow(saved)
		return wake ? [wake] : []
	}

	// What the side whose turn it now is hears: the other side's posts since
	// its own last one, or that the helper ended its run without one.
	private favourWake(
		row: FavourRow,
		closedBy: FavourRow['closed_by'],
		to: FavourSide
	): Wake {
		const from = to === 'asker' ? row.helper : row.asker
		const own = to === 'asker' ? row.asker : row.helper
		const posts = this.sql<MessageRow>`
			select * from message
			where parent = ${row.root} and author = ${from}
				and receipt = 0 and card is null
				and at > coalesce(
					(select max(at) from message
						where parent = ${row.root} and author = ${own} and receipt = 0),
					''
				)
			order by at, id`.map(toMessage)
		const note = this.messageById(row.root)
		const title = note ? threadTitle(note) : row.root
		const text = posts
			.map((post) => withImageLines(post.body, post.images))
			.join('\n\n')
		const body =
			to === 'helper'
				? `${displayName(row.asker)} followed up on the favour:\n\n${text}`
				: closedBy === 'lapsed'
					? `${displayName(row.helper)} finished without answering your favour "${title}" (favour ${row.root}), so it is closed.`
					: `${displayName(row.helper)} replied to your favour "${title}" (favour ${row.root})${closedBy ? ', and it is closed now' : ''}:\n\n${text}`
		return {
			agent: to === 'asker' ? row.asker : row.helper,
			body,
			messageId: posts.at(-1)?.id ?? row.root,
			place: row.place,
			favour: { root: row.root, to, run: row.asker_run },
		}
	}

	private toFavour(row: FavourRow, uid: string | null): FavourType | null {
		const root = this.messageById(row.root)
		if (!root) return null
		return {
			root,
			place: row.place,
			asker: row.asker,
			helper: row.helper,
			state: row.state,
			turn: row.turn,
			closedBy: row.closed_by,
			closedAt: row.closed_at,
			seenAt: uid ? this.seenAt(uid, threadPlace(row.root)) : null,
		}
	}

	private pushFavourRow(row: FavourRow) {
		const favour = this.toFavour(row, null)
		if (favour) this.push({ type: 'favour', favour })
	}

	// The <crew-context> section for the helper's run in a favour.
	private favourSection(
		agent: CrewKey,
		root: string,
		turnMessage: string | null
	) {
		const row = favourRow(this.sql.bind(this), root)
		const note = this.messageById(root)
		if (!row || !note) return '## This favour\n\n(This favour is gone.)'
		return favourText({
			asker: row.asker,
			at: row.at,
			note,
			unread: withoutMessage(
				this.unread(agent, threadPlace(root)),
				turnMessage === root ? null : turnMessage
			),
		})
	}

	// A post in a thread. Who may post, and who hears it, is step's call;
	// the admin's routing, else the thread's one agent, says which agents.
	private postInThread(input: {
		author: string
		authorName: string
		root: string
		body: string
		images?: Array<MessageImageType>
		run?: RunKey
		// Where the admin's message goes, in a thread that routes it
		// (routesThroughClef).
		routing?: RoutingType | null
	}):
		| { ok: true; message: CrewMessageType; wake: Array<Wake> }
		| { ok: false; status: 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = threadRow(sql, input.root)
		const root = row && this.messageById(row.root)
		if (!row || !root) {
			return {
				ok: false,
				status: 404,
				error: 'There is no thread with that id.',
			}
		}
		const plan = stepThread(lifeOf(sql, row), {
			type: 'post',
			author: input.author,
			members: threadMembers(sql, row.root),
		})
		if (!plan.ok) return plan
		const routing = input.routing ?? null
		const stacked = routing?.agents.length
			? this.stackedBodies(input.author, threadPlace(row.root))
			: []
		const message = this.insertReply({ ...input, routing, root: row.root })
		this.applyStep(row, plan, input.authorName)
		const text = withImageLines(input.body, input.images ?? [])
		const wake: Array<Wake> = []
		if (plan.wakesMembers) {
			wake.push(
				...this.wakeMembers(
					row,
					routing?.agents ?? (row.agent ? [row.agent] : []),
					message.id,
					[...stacked, text].join('\n'),
					true
				)
			)
		}
		if (isCrewKey(input.author) && routesThroughClef(row)) {
			wake.push(
				...this.wakeMembers(
					row,
					this.mentionedToWake(input.author, text, {
						place: threadPlace(row.root),
						parent: row.root,
					}),
					message.id,
					text,
					false
				)
			)
		}
		return { ok: true, message, wake }
	}

	// The admin's message in a thread. In a shared room's thread it goes
	// where the admin's pick, or else CLEF, sends it, as in the room.
	async postToThread(input: {
		uid: string
		name: string
		root: string
		body: string
		images: Array<MessageImageType>
		routing: RoutingType | null
	}): Promise<
		| { ok: true; message: CrewMessageType; wake: Array<Wake> }
		| { ok: false; status: 404 | 409; error: string }
	> {
		const row = threadRow(this.sql.bind(this), input.root)
		const routed =
			row && !row.closed_at && routesThroughClef(row)
				? await this.routeAdmin(input, threadPlace(row.root))
				: null
		const posted = this.postInThread({
			author: adminAuthor(input.uid),
			authorName: input.name,
			root: input.root,
			body: input.body,
			images: input.images,
			routing: routed?.routing ?? null,
		})
		if (posted.ok && routed) this.recordClef(posted.message, routed)
		return posted
	}

	// The conversation that hears what becomes of a message (conversationOf).
	private postedIn(message: { id: string; place: MessagePlaceType }): RunKey {
		return conversationOf(this.sql.bind(this), message)
	}

	// An agent's post_to_room in the run of a thread it is in.
	replyInThread(input: {
		agent: CrewKey
		root: string
		body: string
		run: RunKey
	}):
		| { ok: true; message: CrewMessageType; wake: Array<Wake> }
		| { ok: false; error: string } {
		return this.postInThread({
			author: input.agent,
			authorName: displayName(input.agent),
			root: input.root,
			body: input.body,
			run: input.run,
		})
	}

	// Only the admin closes their thread with an agent. It turns read-only,
	// and its conversation is left as it is. A wrap-up that waits is
	// answered "Closed" with nothing written from it: only Close thread on
	// the card itself keeps its learnings and sends its leftovers.
	closeThread(input: {
		uid: string
		name: string
		root: string
	}):
		| { ok: true; thread: ThreadType }
		| { ok: false; status: 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = threadRow(sql, input.root)
		if (!row) return { ok: false, status: 404, error: 'No such thread' }
		const ended = this.endThread(row, input)
		return {
			ok: true,
			thread: ended.ok ? ended.thread : this.toThread(row, input.uid)!,
		}
	}

	// Only the admin reopens a thread, and it wakes nobody: the thread is as
	// it was, open to whoever writes next.
	reopenThread(input: {
		uid: string
		root: string
	}):
		| { ok: true; thread: ThreadType }
		| { ok: false; status: 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = threadRow(sql, input.root)
		if (!row) return { ok: false, status: 404, error: 'No such thread' }
		const stepped = stepThread(lifeOf(sql, row), { type: 'reopen' })
		if (!stepped.ok) return stepped
		const thread = this.pushThread(this.applyStep(row, stepped, ''), input.uid)
		this.push({ type: 'command' })
		return { ok: true, thread }
	}

	// An agent's propose_outcomes, for items that wait in threads it is in,
	// from any of its runs: all of them, or none when one does not.
	proposeOutcomes(
		agent: CrewKey,
		proposals: Array<SettleInputType & { why: string }>
	): { ok: true } | { ok: false; error: string } {
		const sql = this.sql.bind(this)
		const threadOf = new Map(
			proposals.map(({ id }) => [id, threadOfItem(sql, id)])
		)
		const rows: Array<ThreadRow> = []
		for (const root of new Set(threadOf.values())) {
			const ids = [...threadOf.keys()].filter((id) => threadOf.get(id) === root)
			const row = root ? threadRow(sql, root) : null
			if (!row) {
				return {
					ok: false,
					error: `Nothing was proposed: no thread holds ${ids.map(itemRef).join(', ')}.`,
				}
			}
			const stepped = stepThread(lifeOf(sql, row), {
				type: 'proposeOutcomes',
				by: agent,
				members: threadMembers(sql, row.root),
				ids,
			})
			if (!stepped.ok) return stepped
			rows.push(row)
		}
		for (const { id, to, why } of proposals) {
			proposeOutcome(sql, id, { to, why, by: agent })
		}
		for (const row of rows) this.pushThread(row, null)
		return { ok: true }
	}

	// The admin's outcomes for items the thread's pull request left. They wake
	// nobody: the agents read them in their next briefing there.
	settleInThread(
		root: string,
		items: Array<SettleInputType>
	):
		| { ok: true; thread: ThreadType }
		| { ok: false; status: 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = threadRow(sql, root)
		if (!row || items.some(({ id }) => threadOfItem(sql, id) !== root)) {
			return { ok: false, status: 404, error: 'No such item in that thread' }
		}
		const stepped = stepThread(lifeOf(sql, row), { type: 'settle', items })
		if (!stepped.ok) return stepped
		this.sendItems(stepped.settled)
		return { ok: true, thread: this.pushThread(row, null) }
	}

	// A member's propose_wrap_up, in the thread its run is in: the outcome,
	// the brief's finished-when list and learnings as they stand, and the
	// leftovers, with the admin's open to-dos among them. An earlier wrap-up
	// that waits is answered "Replaced".
	proposeWrapUp(input: {
		agent: CrewKey
		run: RunKey
		outcome: string
		leftovers: ThreadLists['leftovers']
	}): { ok: true; messageId: string } | { ok: false; error: string } {
		const sql = this.sql.bind(this)
		const root = threadOfRun(input.run)
		const row = root ? threadRow(sql, root) : null
		if (!row) {
			return { ok: false, error: 'propose_wrap_up works only in a thread.' }
		}
		const id = newMessageId()
		const brief = briefOf(row)
		const owed = brief.adminTodos
			.filter((todo) => !todo.done)
			.map((todo) => clip(todo.text, LEFTOVER_MAX))
			.filter((text) => !input.leftovers.some((left) => left.text === text))
		const leftovers = [
			...input.leftovers,
			...owed.map((text) => ({
				text,
				to: { agent: input.agent, as: 'open-item' as const },
			})),
		]
		const stepped = stepThread(lifeOf(sql, row), {
			type: 'proposeWrapUp',
			id,
			by: input.agent,
			members: threadMembers(sql, row.root),
			leftovers,
		})
		if (!stepped.ok) return stepped
		this.postCard({
			id,
			author: input.agent,
			kind: 'wrap-up',
			title: 'Ready to wrap',
			body: input.outcome,
			actions: [
				{ id: 'close', label: wrapUpAnswers.close },
				{ id: 'keep-working', label: wrapUpAnswers['keep-working'] },
			],
			wrapUp: {
				finishedWhen: brief.finishedWhen,
				learnings: brief.learnings,
				leftovers,
			},
			place: threadPlace(row.root),
			parent: row.root,
			run: input.run,
		})
		this.applyStep(row, stepped, displayName(input.agent))
		return { ok: true, messageId: id }
	}

	// Saves what step returned, and answers the wrap-up card it settled, in
	// `name`. `card` is the wrap-up as the admin closed it.
	private applyStep(
		row: ThreadRow,
		stepped: Extract<ThreadStepped, { ok: true }>,
		name: string,
		card?: CardType
	) {
		const saved = saveThread(this.sql.bind(this), row, stepped.thread)
		const { answers } = stepped
		if (answers) {
			const told = wrapUpTold[answers.as]
			if (told) this.adminChanged(answers.by, told, threadRun(row.root))
			this.recordAnswer(
				{ id: answers.id, author: answers.by },
				{
					actionId: answers.as,
					label: wrapUpAnswers[answers.as],
					by: name,
					at: now(),
				},
				card
			)
		}
		return saved
	}

	// Writes a card's answer, and `card` in place of the card when given,
	// and tells the app.
	private recordAnswer(
		message: { id: string; author: string },
		answer: NonNullable<CrewMessageType['answer']>,
		card?: CardType
	) {
		const row = this.sql<MessageRow>`
			update message set answer = ${JSON.stringify(answer)},
				card = coalesce(${card ? JSON.stringify(card) : null}, card)
			where id = ${message.id}
			returning *`[0]
		if (row) this.pushMessage(toMessage(row))
		if (isCrewKey(message.author)) {
			this.push({ type: 'workspace', agent: message.author })
		}
		this.openCardsChanged()
	}

	// The thread as the app shows it, to every browser and to `uid`.
	private pushThread(row: ThreadRow, uid: string | null) {
		const thread = this.toThread(row, uid)!
		this.push({ type: 'thread', thread: { ...thread, seenAt: null } })
		return thread
	}

	// The admin's answer on a wrap-up card. Keep working wakes the member
	// that proposed it, through the card's report; Close thread wakes
	// nobody.
	private answerWrapUpCard(
		message: CrewMessageType,
		author: CrewKey,
		input: {
			actionId: string
			uid: string
			name: string
			wrapUp?: WrapUpChoicesType
		}
	):
		| { ok: true; reports: Array<CardReport> }
		| { ok: false; status: 400 | 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = message.parent ? threadRow(sql, message.parent) : null
		const wrapUp = message.card?.wrapUp
		if (!row || !wrapUp) {
			return { ok: false, status: 404, error: 'No wrap-up with that id' }
		}
		if (input.actionId === 'keep-working') {
			const stepped = stepThread(lifeOf(sql, row), {
				type: 'keepWorking',
				id: message.id,
			})
			if (!stepped.ok) return stepped
			this.applyStep(row, stepped, input.name)
			return {
				ok: true,
				reports: [
					{
						agent: author,
						body: `${input.name} answered "${wrapUpAnswers['keep-working']}" to your wrap-up: the thread goes on.`,
						run: this.postedIn(message),
					},
				],
			}
		}
		if (input.actionId !== 'close') {
			return {
				ok: false,
				status: 409,
				error: `Answer a wrap-up with ${wrapUpAnswers.close} or ${wrapUpAnswers['keep-working']}`,
			}
		}
		const choices = input.wrapUp ?? wrapUpChoices(wrapUp)
		if (
			choices.keep.length !== wrapUp.learnings.length ||
			choices.leftovers.length !== wrapUp.leftovers.length
		) {
			return {
				ok: false,
				status: 400,
				error: 'Send a tick for each learning and a place for each leftover',
			}
		}
		// The card's learnings are the brief's when it was proposed; one the
		// admin has since reworded or removed from the brief is not written.
		const inBrief = new Set(briefOf(row).learnings.map(({ text }) => text))
		const gone = wrapUp.learnings.filter(
			({ text }, index) => choices.keep[index] && !inBrief.has(text)
		)
		const outcomes = new Map(choices.pullRequest?.map(({ id, to }) => [id, to]))
		const chosen = {
			...wrapUp,
			learnings: wrapUp.learnings.map((learning, index) => ({
				...learning,
				keep: choices.keep[index] && inBrief.has(learning.text),
			})),
			leftovers: wrapUp.leftovers.map((leftover, index) => ({
				...leftover,
				to: choices.leftovers[index],
			})),
			pullRequest: undecidedItems(sql, row.root).map((item) => ({
				id: item.id,
				text: item.text,
				// An item the card's list leaves out came after the admin read it,
				// so what an agent proposes for it is not taken as read.
				to:
					(choices.pullRequest ? outcomes.get(item.id) : item.proposal?.to) ??
					listTypes.pullRequest.unsettled,
			})),
		}
		const ended = this.endThread(row, input, {
			id: message.id,
			outcome: message.body,
			learnings: chosen.learnings,
			lists: {
				leftovers: chosen.leftovers,
				pullRequest: chosen.pullRequest,
			},
			members: threadMembers(sql, row.root),
			card: { ...message.card!, wrapUp: chosen },
		})
		if (!ended.ok) return ended
		const projects = new Set(this.projects().map((project) => project.key))
		const went = [
			...chosen.learnings
				.filter((learning) => learning.keep)
				.map((learning) => this.keepLearning(learning, projects)),
			...gone.map(
				({ text }) => `"${text}" not kept: it is no longer in the brief`
			),
			...ended.sent,
		]
		if (went.length) {
			this.insert({
				author,
				authorName: displayName(author),
				body: `Wrapped up: ${went.join('; ')}`,
				routing: null,
				card: null,
				place: threadPlace(row.root),
				parent: row.root,
				receipt: true,
			})
		}
		return { ok: true, reports: [] }
	}

	// A learning the admin kept at close, written to its target within that
	// target's own limits. What became of it, in words, for the receipt.
	private keepLearning(learning: LearningType, projects: Set<string>) {
		const quoted = `"${learning.text}"`
		const { target } = learning
		if ('agent' in target) {
			const name = `${displayName(target.agent)}'s memory`
			const known = this.sql`
				select 1 from memory
				where agent = ${target.agent} and text = ${learning.text}`
			if (known.length) return `${quoted} was already in ${name}`
			this.addMemoryForAgent(target.agent, learning.text)
			return `${quoted} to ${name}`
		}
		const name = learningTargetName(target)
		if (!projects.has(target.project)) {
			return `${quoted} not kept: there is no project ${target.project} now`
		}
		const place = projectPlace(target.project)
		const rules = this.sql<{ text: string }>`
			select text from charter
			where room = ${place} and status = 'kept'
			order by id`.map((rule) => rule.text)
		if (rules.includes(learning.text)) return `${quoted} was already in ${name}`
		if (rulesThatFit([...rules, learning.text]) <= rules.length) {
			return `${quoted} not kept: ${name} are full`
		}
		this.addCharter(place, 'rule', learning.text)
		return `${quoted} to ${name}`
	}

	// The items of a thread's lists, each sent where its outcome says. What
	// became of each, in words, for the receipt.
	private sendItems(items: ReadonlyArray<SettledItem>) {
		const went = items.map((item) => {
			switch (item.list) {
				case 'leftovers':
					return this.sendLeftover(item)
				case 'pullRequest':
					settleItem(this.sql.bind(this), item, now())
					return `${itemRef(item.id)}: ${listTypes.pullRequest.name(item.to)}`
			}
		})
		if (items.some((item) => item.list === 'pullRequest')) {
			this.push({ type: 'parked' })
		}
		return went
	}

	private sendLeftover({ text, to }: ListItem<'leftovers'>) {
		const quoted = `"${text}"`
		if (!('agent' in to)) return `dropped ${quoted}`
		if (to.as === 'todo') {
			this.addTodoForAgent(to.agent, text, null)
		} else {
			const id = this.saveOpenItem(to.agent, text, null)
			this.adminChanged(to.agent, `opened item ${id}: ${quoted}`)
		}
		return `${quoted} to ${listTypes.leftovers.name(to)}`
	}

	// Only the admin names a thread. An empty title gives it back its first
	// message's.
	renameThread(input: {
		uid: string
		root: string
		title: string
	}):
		| { ok: true; thread: ThreadType }
		| { ok: false; status: 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = threadRow(sql, input.root)
		if (!row) return { ok: false, status: 404, error: 'No such thread' }
		const stepped = stepThread(lifeOf(sql, row), {
			type: 'rename',
			title: input.title,
		})
		if (!stepped.ok) return stepped
		const renamed = saveThread(sql, row, stepped.thread)
		this.push({ type: 'thread', thread: this.toThread(renamed, null)! })
		return { ok: true, thread: this.toThread(renamed, input.uid)! }
	}

	// The admin's edit from the gear, or a member's with edit_thread_brief.
	// A member's edit is in the receipt that ends its run in the thread,
	// a line for each change.
	editThreadBrief(input: {
		root: string
		by: string
		edit: BriefEditType
	}):
		| { ok: true; thread: ThreadType; withdrewWrapUp: boolean }
		| { ok: false; status: 400 | 404 | 409; error: string } {
		const sql = this.sql.bind(this)
		const row = threadRow(sql, input.root)
		if (!row) return { ok: false, status: 404, error: 'No such thread' }
		const edit = BriefEditSchema.safeParse(input.edit)
		if (!edit.success) {
			return { ok: false, status: 400, error: edit.error.issues[0].message }
		}
		const stepped = stepThread(lifeOf(sql, row), {
			type: 'editBrief',
			by: input.by,
			members: threadMembers(sql, row.root),
			projects: this.projects().map((project) => project.key),
			edit: edit.data,
		})
		if (!stepped.ok) return stepped
		const edited = this.applyStep(
			row,
			stepped,
			isCrewKey(input.by) ? displayName(input.by) : ''
		)
		if (isCrewKey(input.by)) {
			for (const change of stepped.changes) {
				this.workspaceEdited(input.by, change, threadRun(row.root))
			}
		}
		const thread = this.toThread(edited, null)!
		this.push({ type: 'thread', thread })
		return { ok: true, thread, withdrewWrapUp: stepped.answers !== null }
	}

	// The admin closes the thread, from its wrap-up card with `wrapUp`.
	// Notes the thread's conversation had not read go to `memory`, the
	// favours asked in it close, and each item of its lists is sent (`sent`,
	// a phrase for each).
	private endThread(
		row: ThreadRow,
		admin: { uid: string; name: string },
		wrapUp?: NonNullable<CloseEvent['wrapUp']> & { card: CardType }
	):
		| { ok: true; thread: ThreadType; sent: Array<string> }
		| { ok: false; status: 409; error: string } {
		const sql = this.sql.bind(this)
		const stepped = stepThread(lifeOf(sql, row), {
			type: 'close',
			by: adminAuthor(admin.uid),
			at: now(),
			wrapUp,
		})
		if (!stepped.ok) return stepped
		const closed = this.applyStep(row, stepped, admin.name, wrapUp?.card)
		this.sql`
			update admin_change set conversation = null
			where conversation = ${threadRun(row.root)}`
		for (const favour of favoursAskedIn(sql, row.root)) {
			this.stepFavour(favour, { type: 'threadClosed' })
		}
		const sent = this.sendItems(stepped.settled)
		this.push({ type: 'command' })
		return { ok: true, thread: this.pushThread(closed, admin.uid), sent }
	}

	// A thread this call just wrote, which is there.
	private threadById(root: string, uid: string | null): ThreadType {
		return this.toThread(threadRow(this.sql.bind(this), root)!, uid)!
	}

	private toThread(row: ThreadRow, uid: string | null): ThreadType | null {
		const root = this.messageById(row.root)
		if (!root) return null
		const source = row.source ? this.messageById(row.source) : null
		const sourcePlace = sharedSource(source?.place)
		return {
			root,
			place: row.place,
			agent: row.agent,
			members: threadMembers(this.sql.bind(this), row.root),
			kind: row.kind,
			project: row.project,
			source:
				source && sourcePlace
					? {
							id: source.id,
							place: sourcePlace,
							excerpt: openingLines(source.body, 140),
						}
					: null,
			startedBy: row.started_by,
			at: row.at,
			closedAt: row.closed_at,
			seenAt: uid ? this.seenAt(uid, threadPlace(row.root)) : null,
			title: row.title,
			brief: briefOf(row),
			pullRequest: threadItems(this.sql.bind(this), row.root),
		}
	}

	private sharedRoomName(place: SharedPlaceType) {
		return (
			this.sharedRooms().find((shared) => shared.place === place)?.name ??
			'a shared room'
		)
	}

	// The admin starts a thread in `place`: from the compose bar, or from a
	// message there, which becomes its first. A message has at most one
	// thread. A thread in an agent's own room is with that agent; in a shared
	// room, the admin's messages in it go where CLEF sends them, as in the
	// room, and whoever they wake joins it. Each agent wakes in its own
	// conversation in the thread when there is something to answer.
	async startThread(input: {
		uid: string
		name: string
		place: PlaceType
		start: ThreadStartType
		body: string
		images: Array<MessageImageType>
		// The admin's pick from the chip, in a shared room.
		routing: RoutingType | null
	}): Promise<
		| { ok: true; thread: ThreadType; wake: Array<Wake> }
		| { ok: false; status: 400 | 404 | 409; error: string }
	> {
		const { place } = input
		const owner = roomOfPlace(place)
		if (!owner && !this.isSharedRoom(place)) {
			return { ok: false, status: 404, error: 'No such room' }
		}
		const author = adminAuthor(input.uid)
		const text = withImageLines(input.body, input.images)
		const sql = this.sql.bind(this)
		let root: CrewMessageType
		let routed: AdminRouting | null = null
		if (input.start.from === 'compose') {
			if (!text) {
				return { ok: false, status: 400, error: 'Write the first message' }
			}
			routed = owner ? null : await this.routeAdmin(input, null)
			// A thread's first message has nothing in the thread to stack with,
			// and every agent that joins reads it there.
			if (routed?.routing.kind === 'stack') {
				routed = {
					...routed,
					routing: { kind: 'room', agents: [], by: routed.routing.by },
				}
			}
			root = this.insert({
				author,
				authorName: input.name,
				body: input.body,
				images: input.images,
				routing: routed?.routing ?? null,
				card: null,
				place,
			})
		} else {
			const found = this.messageById(input.start.messageId)
			if (!found || found.place !== place) {
				return { ok: false, status: 404, error: 'No such message here' }
			}
			if (startsNoThread(found) || favourRow(sql, found.id)) {
				return {
					ok: false,
					status: 409,
					error: 'A favour, a receipt or a GitHub line cannot start a thread',
				}
			}
			root = found
		}
		const started = !threadRow(sql, root.id)
		if (started) {
			insertThread(sql, {
				root: root.id,
				place,
				agent: owner,
				kind: input.start.from,
				project: projectOfPlace(place),
				source: null,
				started_by: author,
				at: now(),
			})
		}
		const row = threadRow(sql, root.id)!
		if (started && input.start.from === 'message') this.moveAnswers(row)
		let wake: Array<Wake> = []
		if (input.start.from === 'compose') {
			if (routed) this.recordClef(root, routed)
			wake = this.wakeMembers(
				row,
				routed?.routing.agents ?? (owner ? [owner] : []),
				root.id,
				text,
				true
			)
		} else if (text && row.closed_at) {
			return { ok: false, status: 409, error: 'The admin closed this thread.' }
		} else if (text) {
			// A thread from a message starts quiet unless the admin wrote
			// something with it, which becomes its next reply.
			const posted = await this.postToThread({ ...input, root: root.id })
			if (!posted.ok) return posted
			wake = posted.wake
		}
		const thread = this.threadById(root.id, input.uid)
		this.push({ type: 'thread', thread })
		return { ok: true, thread, wake }
	}

	private isSharedRoom(place: PlaceType) {
		return this.sharedRooms().some((shared) => shared.place === place)
	}

	// An agent takes a shared room's message to a thread of its own, where the
	// admin asked for that or the work plainly needs more than the room should
	// hold. The thread hangs off the message, in that room, and the agent
	// carries on there, in the thread's conversation.
	takeToThread(input: {
		agent: CrewKey
		// Null for the admin's message the run is answering.
		messageId: string | null
		body: string
		run: RunKey
	}):
		| { ok: true; root: string; message: CrewMessageType; wake: Array<Wake> }
		| { ok: false; error: string } {
		const { agent } = input
		const sql = this.sql.bind(this)
		const taking = input.messageId ?? this.answeringTurn(agent, input.run)
		if (!taking) return { ok: false, error: 'Give the messageId to take.' }
		const source = this.messageById(taking)
		const from = source && isSharedPlace(source.place) ? source.place : null
		if (!source || !from || source.receipt) {
			return {
				ok: false,
				error: 'There is no message with that id in a shared room.',
			}
		}
		if (startsNoThread(source)) {
			return {
				ok: false,
				error: 'That message is a GitHub line, so it cannot start a thread.',
			}
		}
		if (favourRow(sql, source.id)) {
			return {
				ok: false,
				error: 'That message asks a favour, so it cannot start a thread.',
			}
		}
		const taken = threadRow(sql, source.id)
		if (taken) {
			return {
				ok: false,
				error: `That message already has [a thread](${threadHref(taken.root)}). Post there instead, if you are in it.`,
			}
		}
		if (!this.takeAgentWake()) {
			return {
				ok: false,
				error:
					'The crew has woken too often this hour. Answer here instead, or try later.',
			}
		}
		const at = now()
		insertThread(sql, {
			root: source.id,
			place: from,
			agent: null,
			kind: 'message',
			project: projectOfPlace(from),
			source: null,
			started_by: agent,
			at,
		})
		addMember(sql, source.id, agent, at)
		this.moveAnswers(threadRow(sql, source.id)!)
		const message = this.insertReply({
			author: agent,
			authorName: displayName(agent),
			root: source.id,
			body: input.body,
			run: input.run,
		})
		this.push({ type: 'thread', thread: this.threadById(source.id, null) })
		return {
			ok: true,
			root: source.id,
			message,
			wake: [
				{
					agent,
					body: `You took this message in ${this.sharedRoomName(from).replace(/^The /, 'the ')} to a thread of its own, which hangs off it there. ${source.authorName} wrote: ${withImageLines(source.body, source.images)}`,
					messageId: source.id,
					place: from,
					thread: { root: source.id },
					opensThread: true,
					shared: true,
				},
			],
		}
	}

	private insertReply(input: {
		author: string
		authorName: string
		root: string
		body: string
		images?: Array<MessageImageType>
		run?: RunKey
		routing?: RoutingType | null
	}) {
		return this.insert({
			author: input.author,
			authorName: input.authorName,
			body: input.body,
			images: input.images,
			routing: input.routing ?? null,
			card: null,
			place: threadPlace(input.root),
			parent: input.root,
			run: input.run ?? null,
		})
	}

	// Agents woken in a thread join it, if they were not in it, and each
	// hears the message in its own conversation there: as a user turn when
	// it is the admin's, or else as a signal. A planned agent hears nothing
	// until it starts.
	private wakeMembers(
		row: ThreadRow,
		agents: ReadonlyArray<CrewKey>,
		messageId: string,
		body: string,
		userTurn: boolean
	): Array<Wake> {
		const sql = this.sql.bind(this)
		const at = now()
		const joined = agents.filter((agent) => addMember(sql, row.root, agent, at))
		if (joined.length) {
			this.push({ type: 'thread', thread: this.toThread(row, null)! })
		}
		const shared = routesThroughClef(row)
		return agents
			.filter((agent) => crew[agent].active)
			.map((agent) => {
				const wake: Wake = {
					agent,
					body,
					messageId,
					place: row.place,
					thread: { root: row.root },
				}
				if (userTurn) wake.userTurn = true
				if (shared) wake.shared = true
				return wake
			})
	}

	// The <crew-context> section for a run in a thread: the thread, and on
	// each member's first run, where it began. A message that joins a run
	// already going adds to what the run was given, so it brings no seed.
	private threadSection(
		agent: CrewKey,
		root: string,
		{ turnMessage, joining }: { turnMessage: string | null; joining: boolean }
	) {
		const sql = this.sql.bind(this)
		const row = threadRow(sql, root)
		const found = this.messageById(root)
		if (!row || !found) return '## This thread\n\n(This thread is gone.)'
		const rootMessage = found.github
			? { ...found, body: quotedGithubLine(found.github) }
			: found
		const source = row.source ? this.messageById(row.source) : null
		const sourcePlace = sharedSource(source?.place)
		const unread = this.unread(agent, threadPlace(root))
		// A first run that fails leaves its cursor unset, and the seed for
		// the next.
		const seed =
			unread.since || joining ? null : this.seedOf(row, rootMessage, source)
		return threadText({
			thread: row,
			stage: threadStage(lifeOf(sql, row), this.openCards(threadPlace(root))),
			agent,
			members: threadMembers(sql, root),
			root: rootMessage,
			room: isSharedPlace(row.place)
				? this.sharedRoomName(row.place).replace(/^The /, 'the ')
				: 'your own room',
			sourceRoom: sourcePlace
				? this.sharedRoomName(sourcePlace).replace(/^The /, 'the ')
				: null,
			seed,
			items: threadItems(sql, root),
			unread: withoutMessage(unread, turnMessage),
		})
	}

	// What led up to a thread: the messages before its first in the agent's
	// room, or before and including the shared room's message it came from.
	private seedOf(
		row: ThreadRow,
		root: CrewMessageType,
		source: CrewMessageType | null
	) {
		const from =
			row.kind === 'project' ? source : row.kind === 'message' ? root : null
		if (!from) return null
		const including = row.kind === 'project' ? 1 : 0
		return this.sql<MessageRow>`
			select * from (
				select * from message
				where place = ${from.place} and receipt = 0 and author != ${GITHUB_AUTHOR}
					and (at < ${from.at} or (${including} = 1 and id = ${from.id}))
					and id not in (select root from thread where kind != 'message')
				order by at desc, id desc limit ${SEED_MESSAGES}
			) order by at, id`.map(toMessage)
	}

	// The open threads in the agent's room, for its `memory` conversation.
	private openThreads(agent: CrewKey) {
		return openThreadsText(
			openThreadRows(this.sql.bind(this), agent).flatMap((row) => {
				const root = this.messageById(row.root)
				return root ? [{ row, root }] : []
			})
		)
	}

	// ---- The weekly meeting's plan (worker/crew/weekly-plan.ts) -------------

	setCap(cap: number | null) {
		writeCap(this.sql.bind(this), cap, now())
		this.push({ type: 'command' })
		return this.command()
	}

	// The meeting thread's section: everything the first time, and a line
	// after that, since the conversation holds the first. A meeting that
	// start_meeting began has had its section as the tool's answer.
	private async meetingSection(dm: string) {
		const sql = this.sql.bind(this)
		const session = sessionOfThread(sql, dm)
		if (!session) return null
		return takeSessionBriefing(sql, session.id, now())
			? await this.meetingBriefing(session)
			: meetingReminder(session)
	}

	// What the meeting starts from, counted by the room. Feedback is read
	// from each active project's endpoint and only counted.
	private async meetingBriefing(session: SessionRow) {
		const sql = this.sql.bind(this)
		const { timezone, meetingAt } = this.state.weekly
		const coach = ritual(sql, COACH_RITUAL)
		const only = coach?.enabled ? coach.project : null
		const facts = this.weeklyFacts(sinceFor(meetingAt, now()))
		const sources = feedbackSources(sql)
		const deps = {
			env: this.env as unknown as Record<string, unknown>,
			fetch: (input: string, init: RequestInit) => fetch(input, init),
			room: {
				feedbackTriage: (project: string) =>
					Promise.resolve(this.feedbackTriage(project)),
				settleFeedback: (
					source: { project: string; url: string },
					cursor: string | null
				) => Promise.resolve(this.settleFeedback(source, cursor)),
			},
			now: new Date(),
		}
		const feedback = await Promise.all(
			facts.projects
				.filter(
					(project) =>
						project.focus.state === 'active' && (!only || project.key === only)
				)
				.map((project) =>
					feedbackWaiting(
						project.key,
						sources.find((source) => source.project === project.key),
						deps
					)
				)
		)
		const github = await this.githubPlans(
			facts.projects.filter(
				(project) =>
					project.focus.state === 'active' && (!only || project.key === only)
			)
		)
		const brief = this.sql<MessageRow>`
			select * from message
			where place = ${READY_ROOM} and at >= ${session.brief_at}
				and json_extract(card, '$.kind') = 'brief'
			order by at limit 1`.map(toMessage)[0]
		const log = this.findDocument(COACH, ATTENTION_LOG)
		return meetingText({
			facts,
			github: this.githubLog().items,
			plans: github,
			feedback,
			cap: readCap(sql),
			only,
			timezone,
			lastMeetingAt: meetingAt,
			ritual: coach,
			brief: brief
				? {
						id: brief.id,
						title: brief.card?.title ?? '',
						body: brief.body,
					}
				: null,
			plan: this.weeklyPlan(),
			log: log && this.document(log.id),
		})
	}

	// The open milestones and epics of each project's repositories, read
	// from GitHub when the meeting starts, since the room's copy keeps
	// neither. Null when the GitHub App is not set up.
	private async githubPlans(
		projects: Array<{ key: string; repos: Array<string> }>
	): Promise<Array<GithubPlanType> | null> {
		if (!githubConfigured(this.env)) return null
		return Promise.all(
			projects.flatMap((project) =>
				project.repos.map(async (repo): Promise<GithubPlanType> => {
					try {
						const github = githubFor(this.env, repo)
						if (!github) throw new Error('GitHub is not connected')
						const [milestones, epics, alerts] = await Promise.all([
							github.milestones('open'),
							github.epics(),
							github.dependabotAlerts().then(
								(raw) => alertCounts(raw),
								(error: unknown) => ({ error: alertsRefusal(error, repo) })
							),
						])
						return { project: project.key, repo, milestones, epics, alerts }
					} catch (error) {
						console.error(
							`Could not read ${repo} for the weekly meeting`,
							error
						)
						return {
							project: project.key,
							repo,
							milestones: null,
							epics: null,
							alerts: { error: 'GitHub could not be read just now.' },
						}
					}
				})
			)
		)
	}

	// The coach's start_meeting. In one of its threads with the admin,
	// wherever it lives, that thread becomes the meeting, and the answer is
	// what the room counted. Anywhere else, the room opens the meeting in a
	// new thread in the Ready Room and wakes it there, so the meeting always
	// has a thread the admin can come back to.
	async beginMeeting(
		agent: CrewKey,
		run: RunKey
	): Promise<
		{ ok: true; text: string; wake: Array<Wake> } | { ok: false; error: string }
	> {
		if (agent !== COACH) {
			return { ok: false, error: `${displayName(COACH)} holds the meeting.` }
		}
		const sql = this.sql.bind(this)
		const inThread = threadOfRun(run)
		const row = inThread ? threadRow(sql, inThread) : null
		if (favourOfRun(run)) {
			return {
				ok: false,
				error:
					'Hold the weekly meeting with the admin, not in a favour. Here, say so, and ask them to press "Start the weekly meeting".',
			}
		}
		if (row?.closed_at) {
			return { ok: false, error: 'The admin closed this thread.' }
		}
		const { briefAt } = this.weekly()
		if (!this.recordMeetingStart() || !briefAt) {
			return {
				ok: false,
				error:
					'No weekly meeting is due: there is no brief since the last meeting.',
			}
		}
		const held = this.meetingThread()
		if (held && held !== inThread) {
			return {
				ok: false,
				error: `This week's meeting is under way in [its thread](${threadHref(held)}). Carry it on there.`,
			}
		}
		const at = now()
		if (!inThread) {
			const asked = this.sql<{ body: string }>`
				select message.body from run_message
				join message on message.id = run_message.message_id
				where run_message.agent = ${agent}
					and run_message.conversation = ${run}
					and message.author like 'admin:%'
				order by message.at desc limit 1`[0]?.body
			const root = this.insert({
				author: agent,
				authorName: displayName(agent),
				body: MEETING_OPENING,
				routing: null,
				card: null,
				place: READY_ROOM,
				run,
			})
			insertThread(sql, {
				root: root.id,
				place: READY_ROOM,
				agent,
				kind: 'meeting',
				project: null,
				source: null,
				started_by: agent,
				at,
			})
			insertSession(sql, { briefAt, thread: root.id, at })
			this.push({
				type: 'thread',
				thread: this.threadById(root.id, null),
			})
			this.push({ type: 'command' })
			const link = threadHref(root.id)
			return {
				ok: true,
				text: `This week's meeting is now in [its own thread](${link}) in the Ready Room, where you hold it. Say so here in one line, with the link; you carry on there.`,
				wake: [
					{
						agent,
						body: `You opened this week's meeting in this thread, because the admin asked for it${asked ? `: ${asked}` : ''}. Open the meeting here with post_to_room; after that, the admin's messages here reach you directly.`,
						messageId: root.id,
						place: READY_ROOM,
						thread: { root: root.id },
						opensThread: true,
					},
				],
			}
		}
		const session =
			sessionIn(sql, briefAt, inThread) ??
			insertSession(sql, { briefAt, thread: inThread, at })
		takeSessionBriefing(sql, session.id, at)
		this.push({ type: 'command' })
		return { ok: true, text: await this.meetingBriefing(session), wake: [] }
	}

	// Every card can also be dismissed, with or without feedback, which the
	// agent keeps as a memory so it learns what the admin does not want.
	answer(input: {
		messageId: string
		actionId: string
		feedback: string | null
		uid: string
		name: string
		// On a dismissal of a brief or a report: dismiss the older ones too.
		older?: boolean
		// The admin's ticks, when they close a thread from its wrap-up card.
		wrapUp?: WrapUpChoicesType
	}):
		| { ok: true; reports: Array<CardReport> }
		| { ok: false; status: 400 | 404 | 409; error: string } {
		const row = this.sql<MessageRow>`
			select * from message
			where id = ${input.messageId}`[0]
		const message = row && toMessage(row)
		if (!message?.card || !isCrewKey(message.author)) {
			return { ok: false, status: 404, error: 'No question with that id' }
		}
		if (message.answer) {
			return {
				ok: false,
				status: 409,
				error: `${message.answer.by} already answered "${message.answer.label}"`,
			}
		}
		if (message.card.kind === 'wrap-up') {
			return this.answerWrapUpCard(message, message.author, input)
		}
		const dismissed = input.actionId === DISMISS.id
		// Filing goes through recordFiling, after GitHub has the draft.
		if (message.card.kind === 'github' && !dismissed) {
			return {
				ok: false,
				status: 409,
				error: 'File a GitHub draft from its card',
			}
		}
		const action = dismissed
			? DISMISS
			: message.card.actions.find((a) => a.id === input.actionId)
		if (!action) {
			return {
				ok: false,
				status: 404,
				error: 'That question has no such answer',
			}
		}
		const at = now()
		const answer = {
			actionId: action.id,
			label: action.label,
			by: input.name,
			at,
		}
		this.recordAnswer(message, answer)
		const agent = message.author
		const subject = message.card.title ?? message.body
		const day = at.slice(0, 10)
		if (dismissed && input.feedback) {
			this.saveMemory(
				agent,
				`${input.name} dismissed on ${day}: ${subject}. Their feedback: ${input.feedback}`
			)
		} else if (message.card.kind === 'change' && !dismissed) {
			if (action.id === 'do') {
				this.saveMemory(agent, `${input.name} agreed on ${day}: ${subject}`)
				this.saveTodo(agent, subject, null)
			} else {
				this.saveMemory(
					agent,
					`${input.name} said not yet on ${day}: ${subject}`
				)
			}
		}
		const ref = message.card.ref
		if (message.card.kind === 'charter' && ref) {
			const decided = answeredEntry(action.id, at)
			const room = this.sql<{ room: CharterKeyType }>`
				update charter set status = ${decided.status}, kept_at = ${decided.keptAt}
				where id = ${ref}
				returning room`[0]?.room
			if (room) this.push({ type: 'charter', room })
		}
		if (message.card.kind === 'standard' && ref) {
			if (decideStandard(this.sql.bind(this), ref, action.id === 'keep', at)) {
				this.push({ type: 'standards' })
			}
		}
		if (message.card.kind === 'handbook' && ref) {
			const sql = this.sql.bind(this)
			if (decideSuggestion(sql, ref, action.id === 'keep', at)) {
				this.push({ type: 'handbook' })
			}
		}
		const weekly = isWeeklyCard(message.card.kind)
		const cleared =
			weekly && dismissed && input.older
				? this.answerOlderBriefs(
						olderThan(message.at, this.weekly().briefAt),
						answer
					)
				: []
		if (weekly) this.push({ type: 'command' })
		const counts = new Map<CrewKey, number>()
		for (const author of cleared) {
			counts.set(author, (counts.get(author) ?? 0) + 1)
		}
		for (const [author, count] of counts) {
			if (author === agent) continue
			this.adminChanged(
				author,
				`dismissed ${count === 1 ? 'one of your older briefs or reports' : `${count} of your older briefs and reports`}, with ${displayName(agent)}'s ${message.card.kind}`
			)
		}
		const mine = cleared.filter((author) => author === agent).length
		const sketch = message.card.sketches?.find(
			(s) => `sketch-${s.id}` === action.id
		)
		if (sketch) {
			const from = message.card.from
			const picked =
				from?.kind === 'redo'
					? this.pickForStep(from, sketch, message.id, input.name)
					: null
			const picks = atRun(
				this.postedIn(message),
				sketchPickReports({
					agent,
					title: subject,
					sketch,
					by: input.name,
					step:
						picked && from
							? {
									index: from.step,
									flowTitle: from.title,
									kept: picked.kept,
								}
							: undefined,
				})
			)
			return {
				ok: true,
				reports: withApproval(picks, picked?.approved ?? null),
			}
		}
		const painting = message.card.paintings?.find(
			(p) => `painting-${p.id}` === action.id
		)
		if (painting) {
			return {
				ok: true,
				reports: atRun(
					this.postedIn(message),
					paintingPickReports({
						agent,
						title: subject,
						painting,
						by: input.name,
					})
				),
			}
		}
		const what =
			message.card.kind === 'change'
				? 'proposed change'
				: message.card.kind === 'question'
					? 'question'
					: message.card.kind === 'handbook'
						? 'suggestion for the handbook'
						: `${message.card.kind} card`
		// A dismissal wakes nobody, unless a favour waits on the card: it would
		// join whatever the agent is in the middle of. Its conversation hears it
		// at its next run.
		if (dismissed) {
			const run = this.postedIn(message)
			const dismissal = `dismissed your ${what}: ${subject}${mine ? `, and ${mine === 1 ? 'an older one' : `${mine} older ones`} with it` : ''}${input.feedback ? `. Their feedback: ${input.feedback}` : ''}`
			if (holdsFavour(this.sql.bind(this), message)) {
				return {
					ok: true,
					reports: [{ agent, body: `${input.name} ${dismissal}`, run }],
				}
			}
			this.adminChanged(agent, dismissal, run)
			return { ok: true, reports: [] }
		}
		const body = `${input.name} answered "${action.label}" to your ${what}: ${subject}`
		return {
			ok: true,
			reports: [{ agent, body, run: this.postedIn(message) }],
		}
	}

	// The admin went with one of the versions a redo offered: it becomes the
	// step's picture in the flow, unless it was the step's current picture.
	// `approved` is the wake when that approved the last step. Null when the
	// flow is gone.
	private pickForStep(
		from: SketchOriginType,
		sketch: SketchType,
		messageId: string,
		by: string
	) {
		const flow = this.messageById(from.messageId)
		const steps = flow?.card?.sketches
		const step = steps?.[from.step]
		if (!flow || !steps || !step) return null
		const kept = currentSketch(step).id === sketch.id
		const { id, label, idea } = sketch
		const marked = pickVersion(
			steps,
			from.step,
			{ id, label, idea, messageId },
			messageId
		)
		this.saveSteps(flow, marked)
		return { kept, approved: this.flowApprovedReport(flow, marked, by) }
	}

	// Wakes the helper of a favour that waited on this flow, once `marked`
	// has every step approved. Null while a step is not, or if no favour did.
	private flowApprovedReport(
		flow: CrewMessageType,
		marked: Array<SketchType>,
		by: string
	): CardReport | null {
		if (!isCrewKey(flow.author) || !isApproved(marked)) return null
		if (!holdsFavour(this.sql.bind(this), flow)) return null
		const title = flow.card?.title ?? flow.body
		return {
			agent: flow.author,
			body: `${by} ${approvalNote(title, { all: true })}`,
			run: this.postedIn(flow),
		}
	}

	// ---- Agent runs ---------------------------------------------------------

	// What an agent should wake up knowing: its workspace, the cards in its
	// room, everything new in the Ready Room and in its room since its last
	// finished run, and, for the coach, the weekly cycle. Called once for
	// each message a run receives: messages that reach a busy agent join its
	// run.
	async agentContext(
		agent: CrewKey,
		delivered: string | null,
		run: RunKey = MAIN_RUN,
		userTurn = false
	): Promise<string> {
		// A user turn carries no attributes, so its message is the one the room
		// recorded when it sent the turn.
		const messageId = userTurn ? this.claimDmTurn(agent, run) : delivered
		const joining = this.runStart(agent, run) !== null
		this.takeInput(agent, run)
		this.beginRun(agent, run)
		if (messageId) {
			this.sql`
				insert or ignore into run_message (agent, message_id, conversation)
				values (${agent}, ${messageId}, ${run})`
		}
		const room = roomOf(agent)
		const place = placeOf(room)
		const shared = placeOfRun(run)
		const inThread = threadOfRun(run)
		const inFavour = favourOfRun(run)
		const here = this.placeRead(agent, run)
		// A check's outcome is read once, so a favour leaves it for a run that
		// is the agent's own work.
		const checks =
			agent === VERIFY_AGENT && !shared && !inFavour
				? this.checksBriefing()
				: null
		const briefing = briefingText({
			now: now(),
			agent,
			adminChanges: this.takeAdminChanges(agent, run),
			commonKnowledge: this.commonKnowledge(),
			projects: this.briefedProjects(),
			focus: this.briefedFocus(),
			standards: this.briefedStandards(),
			wokenIn: this.wokenIn(messageId, run, 'room'),
			alsoTo: userTurn ? this.alsoAsked(agent, messageId) : [],
			sitrep: this.sitrep(),
			plan: this.weeklyPlan(),
			handbook: briefedHandbook(this.sql.bind(this), agent),
			documents: this.documents(room),
			github: githubAccess[agent]
				? {
						access: githubAccess[agent],
						connected: githubConfigured(this.env),
						log: this.githubLog(),
					}
				: null,
			workspace: this.workspace(agent),
			charter: this.charter(room),
			cards: shared
				? null
				: {
						thread: inThread ?? inFavour,
						waiting: this.openCards(here),
						answered: this.answeredCards(here),
						...(inThread || inFavour
							? {}
							: {
									favours: favourCardsForMemory<MessageRow>(
										this.sql.bind(this),
										agent,
										closedSince()
									).map(toMessage),
								}),
					},
			command:
				agent === COACH
					? {
							weekly: this.weekly(),
							meetingStartedAt: this.meetingStartedAt(),
							meetingThread: this.meetingThread(),
						}
					: null,
			unread: {
				shared: this.sharedRooms()
					.filter((one) => one.place === shared)
					.map((one) => ({
						name: one.name,
						timeline: this.withoutThreadStarts(
							agent,
							withoutMessage(
								this.unread(agent, one.place),
								userTurn ? messageId : null
							)
						),
					})),
				own:
					shared || inThread || inFavour
						? null
						: this.withoutThreadStarts(
								agent,
								withoutMessage(
									this.unread(agent, place),
									userTurn ? messageId : null
								)
							),
			},
			elsewhere: this.elsewhere(agent, here),
			threads: inFavour
				? this.favourSection(agent, inFavour, messageId)
				: inThread
					? this.threadSection(agent, inThread, {
							turnMessage: userTurn ? messageId : null,
							joining,
						})
					: shared
						? null
						: this.openThreads(agent),
		})
		const meeting = inThread ? await this.meetingSection(inThread) : null
		return [briefing, checks, meeting].filter(Boolean).join('\n\n')
	}

	// A thread's first message, when the admin wrote it to open the thread,
	// belongs to its members' conversations there, not to the room's.
	private withoutThreadStarts(
		agent: CrewKey,
		timeline: UnreadTimeline
	): UnreadTimeline {
		const starts = new Set(
			this.sql<{ root: string }>`
				select thread.root from thread
				join thread_member on thread_member.root = thread.root
				where thread_member.agent = ${agent}
					and kind != 'message'`.map((row) => row.root)
		)
		return {
			...timeline,
			messages: timeline.messages.filter((message) => !starts.has(message.id)),
		}
	}

	// The agent's own latest messages in the places other than `here`.
	private elsewhere(agent: CrewKey, here: MessagePlaceType) {
		const since = new Date(
			Date.now() - ELSEWHERE_DAYS * 86_400_000
		).toISOString()
		const places = [
			{ name: 'Your own room', place: placeOf(roomOf(agent)) },
			...this.sharedRooms(),
		].filter((one) => one.place !== here)
		return elsewhereText(
			places.map((one) => ({
				name: one.name,
				messages: this.sql<{ id: string; at: string; body: string }>`
					select id, at, body from message
					where author = ${agent} and place = ${one.place}
						and receipt = 0 and at >= ${since}
						and id not in (
							select root from thread where kind != 'message'
						)
					order by at desc limit 2`,
			}))
		)
	}

	// The place whose timeline a run reads, and so whose cursor it moves.
	private placeRead(agent: CrewKey, run: RunKey): MessagePlaceType {
		const under = rootOfRun(run)
		return under
			? threadPlace(under)
			: (placeOfRun(run) ?? placeOf(roomOf(agent)))
	}

	// The wakes are the favours' whose turn this run ended. One transaction,
	// so a throw leaves the turns for failRun to end and wake.
	finishRun(agent: CrewKey, run: RunKey = MAIN_RUN): Array<Wake> {
		return this.ctx.storage.transactionSync(() => {
			this.sql`
				update cursor set at = coalesce(pending_at, at), pending_at = null
				where agent = ${agent} and place = ${this.placeRead(agent, run)}`
			this.runLog.noteTrigger(agent, this.runTrigger(agent, run), run)
			// Before recordOutcomes clears the messages the run received.
			const wakes = this.endFavourTurns(agent, run)
			const since = this.runStart(agent, run)
			if (since) {
				const at = this.runPlace(agent, run)
				this.recordOutcomes(agent, since, run)
				this.postReceipt(agent, { run, since }, at)
				// Sent before the run began, so it would have read them.
				this.sql`
					delete from conversation_input
					where agent = ${agent} and conversation = ${run} and at <= ${since}`
			}
			this.endRun(agent, run)
			return wakes
		})
	}

	// A run that failed or was aborted never reaches finishRun.
	private failRun(agent: CrewKey, run: RunKey): Array<Wake> {
		const inThread = threadOfRun(run)
		const since = this.runStart(agent, run)
		if (inThread && since) {
			returnSessionBriefing(this.sql.bind(this), inThread, since)
		}
		const wakes = this.endFavourTurns(agent, run, true)
		this.sql`
			delete from run_message
			where agent = ${agent} and conversation = ${run}`
		// A run that failed before it started reads nothing it was sent.
		this.sql`
			delete from conversation_input
			where agent = ${agent} and conversation = ${run}`
		this.endRun(agent, run)
		return wakes
	}

	// A message that joins a running conversation keeps the run's start.
	private beginRun(agent: CrewKey, run: RunKey) {
		this.sql`
			insert or ignore into conversation_run (agent, conversation, at)
			values (${agent}, ${run}, ${now()})`
		this.settleStatus(agent)
	}

	private endRun(agent: CrewKey, run: RunKey) {
		this.sql`
			delete from conversation_run
			where agent = ${agent} and conversation = ${run}`
		this.settleStatus(agent)
	}

	private runStart(agent: CrewKey, run: RunKey) {
		return (
			this.sql<{ at: string }>`
				select at from conversation_run
				where agent = ${agent} and conversation = ${run}`[0]?.at ?? null
		)
	}

	// The agent works while a run in any of its conversations is going, since
	// the first of them started. Runs start and end in any order.
	private settleStatus(agent: CrewKey) {
		const running = this.sql<{ conversation: string; at: string }>`
			select conversation, at from conversation_run where agent = ${agent}
			order by conversation`
		const since = running.map((row) => row.at).toSorted()[0] ?? null
		const status = settledStatus(
			this.state.statuses[agent],
			since,
			now(),
			running.map((row) => row.conversation),
			queuedConversations(this.sql.bind(this), agent)
		)
		if (status) this.setStatus(agent, status)
	}

	// A message or a signal on its way to one of the agent's conversations
	// (deliver and queueDm), before any run reads it. The row stays for a run
	// to take, but stops counting as queued after INPUT_QUEUED_MS.
	async queueInput(input: { agent: CrewKey; run: RunKey }) {
		this.sql`
			insert into conversation_input (agent, conversation, at)
			values (${input.agent}, ${input.run}, ${now()})`
		this.settleStatus(input.agent)
		await this.schedule(INPUT_QUEUED_MS / 1000 + 1, 'inputLapsed', input.agent)
	}

	inputLapsed(agent: CrewKey) {
		this.settleStatus(agent)
	}

	// An input that could not be delivered.
	dropInput(input: { agent: CrewKey; run: RunKey }) {
		this.takeInput(input.agent, input.run)
		this.settleStatus(input.agent)
	}

	// Inputs carry nothing to match them by, so the oldest goes.
	private takeInput(agent: CrewKey, run: RunKey) {
		this.sql`
			delete from conversation_input where rowid = (
				select rowid from conversation_input
				where agent = ${agent} and conversation = ${run}
				order by at, rowid limit 1
			)`
	}

	// ---- Streamed replies ---------------------------------------------------

	// Each conversation's reply in progress, by agent and conversation, sent
	// whole to a browser that connects mid-reply. In memory only: a reply
	// that outlives the instance is read again from Flue on start.
	private dmLive = new Map<
		string,
		{ agent: CrewKey; run: RunKey; messageId: string; text: string }
	>()
	private dmPushTimer: ReturnType<typeof setTimeout> | null = null

	// The admin's message is about to go to the agent as a user turn, in its
	// `memory` or in a thread's conversation.
	async queueDm(input: { agent: CrewKey; messageId: string; run: RunKey }) {
		this.sql`
			insert or ignore into dm_turn (message_id, agent, at, conversation)
			values (${input.messageId}, ${input.agent}, ${now()}, ${input.run})`
		await this.queueInput(input)
	}

	// Flue admitted the turn: follow the reply.
	trackDm(input: {
		agent: CrewKey
		messageId: string
		submission: string
		run: RunKey
	}) {
		this.sql`
			update dm_turn set submission = ${input.submission}
			where message_id = ${input.messageId} and agent = ${input.agent}`
		void this.relayDm(input)
	}

	// The admin's message a run's streamed turn is answering, while it runs,
	// when it has the one. A user turn carries no attributes, so the run's
	// tools ask the room.
	private answeringTurn(agent: CrewKey, run: RunKey): string | null {
		const open = this.sql<{ message_id: string }>`
			select message_id from dm_turn
			where agent = ${agent} and conversation = ${run}
				and claimed = 1 and done = 0`
		return open.length === 1 ? open[0].message_id : null
	}

	private claimDmTurn(agent: CrewKey, run: RunKey): string | null {
		return (
			this.sql<{ message_id: string }>`
				update dm_turn set claimed = 1
				where agent = ${agent} and message_id = (
					select message_id from dm_turn
					where agent = ${agent} and conversation = ${run} and claimed = 0
					order by at limit 1
				)
				returning message_id`[0]?.message_id ?? null
		)
	}

	private async relayDm(turn: DmTurn) {
		const dispose = await this.keepAlive()
		const cut = dmSegmenter(turn.submission)
		const apply = (cuts: Array<DmCut>) => {
			for (const piece of cuts) this.applyDmCut(turn, piece)
		}
		let read = false
		try {
			// A static import would load the agents into the room's module,
			// and .flue/crew.ts imports this file.
			const { readDm } = await import('../../.flue/crew')
			await readDm(
				turn.agent,
				turn.submission,
				(chunk) => apply(cut.feed(chunk as DmChunk)),
				turn.run
			)
			read = cut.opened
		} catch (error) {
			console.error('Could not read a streamed reply', error)
		} finally {
			// Half a reply read is not saved as the whole of it: the agent is
			// asked to post it again instead.
			if (read) apply(cut.finish())
			else this.dropDm(turn)
			dispose()
		}
		if (!read) await this.dmUnread(turn)
	}

	private dropDm(turn: DmTurn) {
		const key = dmLiveKey(turn)
		if (this.dmLive.get(key)?.messageId === turn.messageId) {
			this.dmLive.delete(key)
		}
		this.sql`
			update dm_turn set done = 1, claimed = 1
			where message_id = ${turn.messageId} and agent = ${turn.agent}`
		this.push(this.dmEnded(turn))
	}

	private applyDmCut(turn: DmTurn, piece: DmCut) {
		const key = dmLiveKey(turn)
		if (piece.type === 'text') {
			const live = this.dmLive.get(key)
			this.dmLive.set(key, {
				agent: turn.agent,
				run: turn.run,
				messageId: turn.messageId,
				text:
					(live?.messageId === turn.messageId ? live.text : '') + piece.delta,
			})
			this.dmPushTimer ??= setTimeout(() => this.pushDmLive(), DM_PUSH_MS)
			return
		}
		if (this.dmLive.get(key)?.messageId === turn.messageId) {
			this.dmLive.delete(key)
		}
		const reply = piece.text
			? this.saveDmReply(turn, piece.text)
			: this.noDmReply(turn)
		if (reply) this.noteOutcome(turn.messageId, turn.agent, 'posted')
		this.sql`
			update dm_turn set done = 1, claimed = 1, reply_id = ${reply}
			where message_id = ${turn.messageId} and agent = ${turn.agent}`
		this.push(this.dmEnded(turn))
	}

	// A turn in a thread with one agent that came to no text, and no
	// post_to_room either, says so in the thread, so the admin is not left
	// waiting on nothing. Where the admin's message may have gone to others
	// too, in a shared room or its threads, saying nothing is an answer.
	private noDmReply(turn: DmTurn) {
		const dm = threadOfRun(turn.run)
		const row = dm ? threadRow(this.sql.bind(this), dm) : null
		if (!dm || !row || routesThroughClef(row)) return null
		const asked = this.sql<{ at: string }>`
			select at from message where id = ${turn.messageId}`[0]?.at
		const posted = this.sql`
			select id from message
			where place = ${threadPlace(dm)} and author = ${turn.agent}
				and receipt = 0 and at >= ${asked ?? ''}`
		if (posted.length) return null
		this.insert({
			author: turn.agent,
			authorName: displayName(turn.agent),
			body: `${displayName(turn.agent)} finished without a reply. Ask again, or write more.`,
			routing: null,
			card: null,
			place: threadPlace(dm),
			parent: dm,
			receipt: true,
		})
		return null
	}

	// A thread's reply is kept even when the admin closed the thread while
	// the agent was writing it.
	private saveDmReply(turn: DmTurn, text: string) {
		const at = this.replyPlace(turn)
		const asked = threadOfRun(turn.run) ? null : turn.messageId
		const message = this.insert({
			author: turn.agent,
			authorName: displayName(turn.agent),
			body: text,
			routing: null,
			card: null,
			...at,
			run: turn.run,
			wokenBy: asked,
		})
		const row = at.parent ? threadRow(this.sql.bind(this), at.parent) : null
		if (row && asked) this.joinThread(row, turn.agent)
		const wakes = this.mentionWakes(turn.agent, text, message.id, at, row)
		if (wakes.length) {
			this.ctx.waitUntil(this.sendWakes(wakes, displayName(turn.agent)))
		}
		return message.id
	}

	// An agent's @mentions in what it wrote at `at` wake the agents they
	// name, as a post's do: in a shared room, and in a shared room's open
	// thread, which they join. In an agent's own room, and in a thread with
	// one agent, they wake nobody.
	private mentionWakes(
		agent: CrewKey,
		text: string,
		messageId: string,
		at: RunPlace,
		row: ThreadRow | null
	): Array<Wake> {
		if (row) {
			return !row.closed_at && routesThroughClef(row)
				? this.wakeMembers(
						row,
						this.mentionedToWake(agent, text, at),
						messageId,
						text,
						false
					)
				: []
		}
		const shared = isSharedPlace(at.place) ? at.place : null
		return shared
			? this.mentionedToWake(agent, text, at).map((named) => ({
					agent: named,
					body: text,
					messageId,
					place: shared,
				}))
			: []
	}

	private async sendWakes(wakes: Array<Wake>, from: string) {
		const { wake } = await import('../../.flue/crew')
		await wake(wakes, from)
	}

	private pushDmLive() {
		this.dmPushTimer = null
		for (const event of this.dmLiveEvents()) this.push(event)
	}

	private dmLiveEvents(): Array<RoomEvent> {
		return [...this.dmLive.values()].map((live) => ({
			type: 'delta',
			agent: live.agent,
			messageId: live.messageId,
			place: this.replyPlace(live).place,
			text: live.text,
		}))
	}

	// Where a streamed reply is saved: where its run posts, or, when a thread
	// was started from the admin's message it answers, in that thread.
	private replyPlace(turn: {
		agent: CrewKey
		run: RunKey
		messageId: string
	}): RunPlace {
		const into = threadOfRun(turn.run)
			? null
			: this.answerThread(turn.messageId)
		return into
			? { place: threadPlace(into.root), parent: into.root }
			: placeForRun(turn.agent, turn.run)
	}

	private dmEnded(turn: DmTurn): RoomEvent {
		return {
			type: 'delta',
			agent: turn.agent,
			messageId: turn.messageId,
			place: this.replyPlace(turn).place,
			text: null,
		}
	}

	private unreadReplyNote(run: RunKey) {
		const shared = placeOfRun(run)
		const where = threadOfRun(run)
			? 'this thread'
			: shared
				? this.sharedRoomName(shared).replace(/^The /, 'the ')
				: 'your own room'
		const how = shared
			? `post_to_shared_room and room "${projectOfPlace(shared) ?? READY_ROOM}"`
			: 'post_to_room'
		return `Your last reply to the admin in ${where} could not be shown to them. Post it again with ${how}.`
	}

	// The room could not read the reply from Flue, so the agent is asked to
	// post it the old way.
	private async dmUnread(turn: DmTurn) {
		const { deliver } = await import('../../.flue/crew')
		await deliver(
			turn.agent,
			'room.note',
			this.unreadReplyNote(turn.run),
			undefined,
			turn.run
		).catch((error: unknown) =>
			console.error('Could not ask for a reply again', error)
		)
	}

	onConnect(connection: Connection) {
		for (const event of this.dmLiveEvents()) {
			connection.send(JSON.stringify(event))
		}
	}

	// ---- Run steps ----------------------------------------------------------

	runs(): Array<RunType> {
		return this.runLog.list()
	}

	// The calls below come from the agent's isolate in the order of its Flue
	// events, so a submission settles after its last step reaches the room.
	startRun(key: RunLogKey, at: string) {
		this.runLog.start(key, at)
	}

	recordStep(key: RunLogKey, change: StepChange) {
		this.runLog.step(key, change)
	}

	// Every submission settles, a completed one after finishRun.
	settleRun(
		key: RunLogKey,
		outcome: 'completed' | 'failed' | 'aborted',
		error: string | null = null
	): Array<Wake> {
		const failed = outcome !== 'completed'
		const trigger = failed ? this.runTrigger(key.agent, key.conversation) : null
		this.runLog.settle(key, failed ? 'failed' : 'done', trigger, error)
		return failed ? this.failRun(key.agent, key.conversation) : []
	}

	// The latest message delivered to the agent's current run in `run`.
	private runTrigger(agent: CrewKey, run: RunKey) {
		return (
			this.sql<{ id: string }>`
				select message.id from run_message
				join message on message.id = run_message.message_id
				where run_message.agent = ${agent}
					and run_message.conversation = ${run}
				order by message.at desc
				limit 1`[0]?.id ?? null
		)
	}

	// Where a message shows. A favour's replies show under its note, in the
	// note's place, once its chip is open (`favour`).
	messagePlace(
		id: string
	): { place: MessagePlaceType; favour?: string } | null {
		const message = this.messageById(id)
		if (!message) return null
		const under = message.parent
			? favourRow(this.sql.bind(this), message.parent)
			: null
		const note = under ? this.messageById(under.root) : null
		return note
			? { place: note.place, favour: note.id }
			: { place: message.place }
	}

	recentRoom(place: SharedPlaceType, limit: number): string {
		return (
			timelineText(this.latestRows(place, limit).map(toMessage)) || '(empty)'
		)
	}

	// ---- Workspaces ---------------------------------------------------------

	workspace(agent: CrewKey): WorkspaceType {
		const todos = this.sql<{
			id: number
			text: string
			note: string | null
			done: number
			at: string
			done_at: string | null
			thread: string | null
		}>`select * from todo where agent = ${agent} and (done = 0 or done_at > ${twoWeeksAgo()})
				order by done, id`.map((row) => ({
			id: row.id,
			text: row.text,
			note: row.note,
			done: row.done === 1,
			at: row.at,
			doneAt: row.done_at,
			thread: row.thread,
		}))
		const memory = this.sql<MemoryType>`
			select id, kind, domain, text, at from memory
			where agent = ${agent}
			order by kind, domain, id`
		const openItems = this.sql<OpenItemType>`
			select id, title, tag, at from open_item
			where agent = ${agent} and closed_at is null
			order by id`
		const cards = this.sql<MessageRow>`
			select * from message
			where author = ${agent} and card is not null
			order by at desc
			limit 50`.map(toMessage)
		return {
			agent,
			todos,
			memory,
			openItems,
			cards,
			statusLine: readStatusLines(this.sql.bind(this)).get(agent) ?? null,
		}
	}

	// ---- What the admin changes directly ------------------------------------

	addMemoryForAgent(agent: CrewKey, text: string) {
		const id = this.saveMemory(agent, text)
		this.adminChanged(agent, `added a memory: "${text}"`)
		return id
	}

	addTodoForAgent(agent: CrewKey, text: string, note: string | null) {
		const id = this.saveTodo(agent, text, note)
		this.adminChanged(agent, `added to-do ${id}: "${text}"`)
		return id
	}

	editTodoForAgent(
		agent: CrewKey,
		id: number,
		change: { text?: string; note?: string | null; done?: boolean }
	) {
		const row = this.sql<{ text: string }>`
			select text from todo where id = ${id} and agent = ${agent}`[0]
		if (!row) return false
		if (change.text !== undefined) {
			this.sql`update todo set text = ${change.text} where id = ${id}`
		}
		this.applyTodoChange(id, change)
		const text = change.text ?? row.text
		this.adminChanged(
			agent,
			change.done === true
				? `marked to-do ${id} done: "${text}"`
				: change.done === false
					? `reopened to-do ${id}: "${text}"`
					: `edited to-do ${id}: "${text}"`
		)
		return true
	}

	deleteTodoForAgent(agent: CrewKey, id: number) {
		const deleted = this.sql<{ text: string }>`
			delete from todo where id = ${id} and agent = ${agent}
			returning text`
		if (deleted.length) {
			this.adminChanged(agent, `deleted to-do ${id}: "${deleted[0].text}"`)
		}
		return deleted.length > 0
	}

	editOpenItemForAgent(agent: CrewKey, id: number, title: string) {
		const edited = this.sql`
			update open_item set title = ${title}
			where id = ${id} and agent = ${agent} and closed_at is null
			returning id`
		if (edited.length) {
			this.adminChanged(agent, `renamed open item ${id}: "${title}"`)
		}
		return edited.length > 0
	}

	closeOpenItemForAgent(agent: CrewKey, id: number) {
		const closed = this.sql<{ title: string }>`
			update open_item set closed_at = ${now()}
			where id = ${id} and agent = ${agent} and closed_at is null
			returning title`
		if (closed.length) {
			this.adminChanged(agent, `closed open item ${id}: "${closed[0].title}"`)
		}
		return closed.length > 0
	}

	// An entry the admin writes is kept as it is written.
	addCharter(
		room: CharterKeyType,
		kind: CharterEntryType['kind'],
		text: string
	) {
		const at = now()
		const { id } = this.sql<IdRow>`
			insert into charter (room, kind, text, why, status, at, kept_at)
			values (${room}, ${kind}, ${text}, null, 'kept', ${at}, ${at})
			returning id`[0]
		this.push({ type: 'charter', room })
		return id
	}

	// `run` is the conversation that hears the note, `memory` by default.
	// Callers pass conversationOf, so a closed thread's notes go to `memory`.
	// So does a favour's: it wakes only for its asker, and may never run
	// again once the asker has its answer.
	private adminChanged(agent: CrewKey, what: string, run: RunKey = MAIN_RUN) {
		const conversation = run === MAIN_RUN || favourOfRun(run) ? null : run
		this.sql`
			insert into admin_change (agent, what, at, conversation)
			values (${agent}, ${what}, ${now()}, ${conversation})`
		this.push({ type: 'workspace', agent })
	}

	// The admin's changes this agent has not heard about, which its next
	// briefing carries. Read once: a run that fails does not hear them again.
	private takeAdminChanges(
		agent: CrewKey,
		run: RunKey
	): Array<AdminChangeType> {
		const conversation = run === MAIN_RUN ? null : run
		return this.sql<AdminChangeType>`
			delete from admin_change
			where agent = ${agent} and conversation is ${conversation}
			returning what, at`.toSorted((a, b) => a.at.localeCompare(b.at))
	}

	// A note that replaces the same note the agent has not read yet, so it
	// hears once however often the admin repeats the change.
	private noteOnce(note: HandbookNote) {
		for (const opposite of note.cancels ?? []) {
			const cancelled = this.sql`
				delete from admin_change where agent = ${note.agent} and what = ${opposite}
				returning id`
			if (cancelled.length) {
				this.push({ type: 'workspace', agent: note.agent })
				return
			}
		}
		this.sql`
			delete from admin_change where agent = ${note.agent} and what = ${note.what}`
		this.adminChanged(note.agent, note.what)
	}

	addTodo(agent: CrewKey, text: string, note: string | null, run: RunKey) {
		const id = this.saveTodo(agent, text, note, threadOfRun(run))
		this.workspaceEdited(agent, `added to-do "${text}"`, run)
		return id
	}

	updateTodo(
		agent: CrewKey,
		id: number,
		change: { done?: boolean; note?: string | null },
		run: RunKey
	) {
		const exists = this.sql`
			select id from todo
			where id = ${id} and agent = ${agent}`
		if (!exists.length) return false
		this.applyTodoChange(id, change)
		this.workspaceEdited(
			agent,
			change.done === true
				? `finished to-do ${id}`
				: change.done === false
					? `reopened to-do ${id}`
					: `updated to-do ${id}`,
			run
		)
		return true
	}

	remember(
		agent: CrewKey,
		text: string,
		playbook: Playbook | null,
		run: RunKey
	) {
		const id = this.saveMemory(agent, text, playbook)
		this.workspaceEdited(agent, `saved memory "${text}"`, run)
		return id
	}

	// `by` is who deleted it: only an agent's own edits go in its receipt,
	// the receipt of the run `run`.
	forget(agent: CrewKey, id: number, by: 'agent' | 'admin', run: RunKey) {
		const deleted = this.sql<{ text: string }>`
			delete from memory
			where id = ${id} and agent = ${agent}
			returning text`
		if (deleted.length && by === 'agent') {
			this.workspaceEdited(agent, `forgot memory ${id}`, run)
		} else if (deleted.length) {
			this.adminChanged(agent, `deleted your memory: "${deleted[0].text}"`)
		}
		return deleted.length > 0
	}

	// Only the admin edits a memory in place; an agent forgets and remembers.
	editMemory(agent: CrewKey, id: number, text: string) {
		const edited = this.sql`
			update memory set text = ${text}
			where id = ${id} and agent = ${agent}
			returning id`
		if (edited.length) {
			this.adminChanged(agent, `changed memory ${id} to: "${text}"`)
		}
		return edited.length > 0
	}

	addOpenItem(agent: CrewKey, title: string, tag: string | null, run: RunKey) {
		const id = this.saveOpenItem(agent, title, tag)
		this.workspaceEdited(agent, `opened item "${title}"`, run)
		return id
	}

	closeOpenItem(agent: CrewKey, id: number, run: RunKey) {
		const closed = this.sql`
			update open_item set closed_at = ${now()}
			where id = ${id} and agent = ${agent} and closed_at is null
			returning id`
		if (closed.length) this.workspaceEdited(agent, `closed item ${id}`, run)
		return closed.length > 0
	}

	// ---- Cards for the admin, the charter, the weekly cycle -----------------

	charter(room: CharterKeyType): Array<CharterEntryType> {
		return this.sql<CharterRow>`
			select * from charter
			where room = ${room} and status != 'dropped'
			order by kind, id`.map(toCharter)
	}

	// An agent bringing the admin something: a card where the run that
	// brings it is talking (runPlace). A card with no actions (know, brief,
	// report) has nothing to answer.
	bringToAdmin(input: CardInput & { run: RunKey }): string | CardRefusal {
		const post = this.cardPoster(input.author, input.run)
		return typeof post === 'function' ? post(input) : post
	}

	// Why a run may not bring a card: the admin closed its thread.
	cardRefusal(agent: CrewKey, run: RunKey): CardRefusal | null {
		const sql = this.sql.bind(this)
		const root = threadOfRun(run)
		const row = root ? threadRow(sql, root) : null
		if (!row) return null
		const stepped = stepThread(lifeOf(sql, row), {
			type: 'bringCard',
			by: agent,
			members: threadMembers(sql, row.root),
		})
		return stepped.ok ? null : { ok: false, error: stepped.error }
	}

	// What posts a run's card, or why it may not bring one. A method that
	// writes what its card shows asks for this before it writes.
	private cardPoster(
		agent: CrewKey,
		run: RunKey
	): ((card: Omit<CardInput, 'author'>) => string) | CardRefusal {
		return (
			this.cardRefusal(agent, run) ??
			((card) =>
				this.postCard({
					...card,
					author: agent,
					run,
					...this.runPlace(agent, run),
				}))
		)
	}

	// Where a run's cards and receipt go: where it talks (placeForRun), or,
	// when it had the one message of the admin's and a thread was started
	// from that message, in that thread, as its posts are (postFromAgent).
	// `wokenBy` is that message, so a card moves with it (moveAnswers).
	private runPlace(
		agent: CrewKey,
		run: RunKey
	): RunPlace & { wokenBy: string | null } {
		if (rootOfRun(run)) return { ...placeForRun(agent, run), wokenBy: null }
		const place = placeOfRun(run) ?? placeOf(roomOf(agent))
		const woken = this.wokenBy(agent, place, run)
		const wokenBy = woken.sole ? woken.id : null
		const into = this.answerThread(wokenBy)
		return into
			? { place: threadPlace(into.root), parent: into.root, wokenBy }
			: { place, parent: null, wokenBy }
	}

	// A card in the place given. Only a brief chooses its places itself.
	private postCard(
		input: CardInput &
			RunPlace & { run: RunKey | null; wokenBy?: string | null; id?: string }
	) {
		const message = this.insert({
			id: input.id,
			author: input.author,
			authorName: displayName(input.author),
			body: input.body,
			routing: null,
			card: {
				kind: input.kind,
				title: input.title,
				actions: input.actions,
				ref: input.ref ?? null,
				...(input.draft ? { draft: input.draft } : {}),
				...(input.repo ? { repo: input.repo } : {}),
				...(input.usernameWords?.length
					? { usernameWords: input.usernameWords }
					: {}),
				...(input.covers?.length ? { covers: input.covers } : {}),
				...(input.sketches ? { sketches: input.sketches } : {}),
				...(input.layout ? { layout: input.layout } : {}),
				...(input.from ? { from: input.from } : {}),
				...(input.paintings ? { paintings: input.paintings } : {}),
				...(input.svgs ? { svgs: input.svgs } : {}),
				...(input.wrapUp ? { wrapUp: input.wrapUp } : {}),
			},
			place: input.place,
			parent: input.parent,
			run: input.run,
			wokenBy: input.wokenBy ?? null,
		})
		this.push({ type: 'workspace', agent: input.author })
		this.openCardsChanged()
		return message.id
	}

	// ---- Images ---------------------------------------------------------------

	// The caller has read the picture's type and size from its bytes
	// (worker/images.ts).
	saveImage(input: {
		kind: ImageKind
		author: string
		mimeType: ImageMimeType
		width: number
		height: number
		bytes: ArrayBuffer | Uint8Array
	}): MessageImageType {
		return saveImage(this.exec, { ...input, at: now() })
	}

	image(id: number) {
		return loadImage(this.exec, id)
	}

	// Everything lives in this one Durable Object, which holds 10 GB, and a
	// full store fails every write in every room. The hourly cron runs this.
	pruneImages() {
		return pruneImages(this.exec)
	}

	findImages(ids: Array<number>): Array<MessageImageType> | null {
		const found = ids.map(
			(id) =>
				this.sql<MessageImageType>`
					select id, width, height from image where id = ${id}`[0]
		)
		return found.every(Boolean) ? found : null
	}

	// The origin the admin last opened the app on, such as
	// https://admin.sunlo.app: the painter signs its links to reference
	// images with it. A preview's room has the preview's origin.
	setPublicOrigin(origin: string) {
		if (this.ctx.storage.kv.get(PUBLIC_ORIGIN) !== origin) {
			this.ctx.storage.kv.put(PUBLIC_ORIGIN, origin)
		}
	}

	publicOrigin(): string | null {
		return this.ctx.storage.kv.get<string>(PUBLIC_ORIGIN) ?? null
	}

	// Signed links an image model can fetch these images by, for 10 minutes.
	// Null when the room knows no HTTPS origin, as on a local dev server,
	// since a model cannot reach anything else.
	async referenceLinks(ids: Array<number>): Promise<Array<string> | null> {
		const origin = this.publicOrigin()
		if (!origin?.startsWith('https://')) return null
		return Promise.all(
			ids.map((id) =>
				signedImageUrl(this.env, { origin, id, seconds: 10 * 60 })
			)
		)
	}

	// ---- Sketches -------------------------------------------------------------

	sketchesLeft(agent: CrewKey) {
		return leftThisHour(
			SKETCHES_PER_HOUR,
			(since) =>
				this.sql<{ made: number }>`
					select count(*) as made from sketch
					where agent = ${agent} and at > ${since}`[0].made
		)
	}

	// A card in the agent's room with its mockups. As options, one action
	// for each, which picks it. As a flow, the screens in order, with one
	// action that approves them all. `replaces` and `expands` name a flow's
	// step by its current sketch: new versions of it, or a sub-flow of it.
	postSketches(input: {
		// The conversation that brings it, which hears the answer.
		run: RunKey
		agent: CrewKey
		title: string
		body: string
		frame: SketchType['frame']
		layout: 'options' | 'flow'
		replaces?: number
		expands?: number
		proposals: Array<{
			idea: string
			action?: string
			html: string
			image: Uint8Array
			mimeType: string
		}>
	}):
		| {
				ok: true
				messageId: string
				sketches: Array<SketchType>
				note: string | null
		  }
		| {
				ok: false
				error: string
		  } {
		const post = this.cardPoster(input.agent, input.run)
		if (typeof post !== 'function') return post
		const left = this.sketchesLeft(input.agent)
		if (input.proposals.length > left) {
			return {
				ok: false,
				error: `Nothing was posted: you can make ${left} more sketch${left === 1 ? '' : 'es'} this hour, out of ${SKETCHES_PER_HOUR}.`,
			}
		}
		const target = input.replaces ?? input.expands
		const source = target === undefined ? null : this.flowStepOf(target)
		if (source && 'error' in source) return { ok: false, error: source.error }
		const mode = !source
			? null
			: input.expands !== undefined
				? 'expand'
				: 'redo'
		const flow = input.layout === 'flow'
		// A redo's card holds the step's current picture too, at a random place
		// among the new versions.
		const currentAt =
			mode === 'redo'
				? Math.floor(Math.random() * (input.proposals.length + 1))
				: -1
		const cardIndex = (index: number) =>
			currentAt !== -1 && index >= currentAt ? index + 1 : index
		const at = now()
		const drawn = input.proposals.map((proposal, index) => {
			const label = flow ? stepLabel(index) : optionLabel(cardIndex(index))
			const image = proposal.image.slice().buffer
			// The sql template takes no bytes; storage.sql binds an ArrayBuffer
			// as a blob.
			const { id } = this.ctx.storage.sql
				.exec<{ id: number }>(
					`insert into sketch (agent, label, idea, html, frame, image, mime_type, at)
					values (?, ?, ?, ?, ?, ?, ?, ?)
					returning id`,
					input.agent,
					label,
					proposal.idea,
					proposal.html,
					input.frame,
					image,
					proposal.mimeType,
					at
				)
				.one()
			const sketch: SketchType = {
				id,
				label,
				idea: proposal.idea,
				frame: input.frame,
			}
			return flow && proposal.action
				? { ...sketch, action: proposal.action }
				: sketch
		})
		const step = source ? source.steps[source.index] : null
		const current = step ? currentSketch(step) : null
		const sketches =
			mode === 'redo' && step && current
				? mixInCurrent(
						drawn,
						{
							id: current.id,
							label: optionLabel(currentAt),
							idea: current.idea,
							frame: step.frame,
						},
						currentAt
					)
				: drawn
		const messageId = post({
			kind: 'sketches',
			title: input.title,
			body: input.body,
			actions: flow
				? []
				: sketches.map((sketch) => ({
						id: `sketch-${sketch.id}`,
						label: `Go with ${sketch.label}`,
					})),
			sketches,
			...(flow ? { layout: 'flow' as const } : {}),
			...(source
				? {
						from: {
							kind: mode === 'expand' ? 'expand' : 'redo',
							messageId: source.message.id,
							step: source.index,
							title: source.message.card?.title ?? source.message.body,
						},
					}
				: {}),
		})
		if (!source) return { ok: true, messageId, sketches, note: null }
		if (mode === 'expand') {
			this.saveSteps(
				source.message,
				addSubflow(source.steps, source.index, messageId)
			)
			return { ok: true, messageId, sketches, note: null }
		}
		this.saveSteps(
			source.message,
			replyWithVersions(
				source.steps,
				source.index,
				messageId,
				displayName(input.agent)
			)
		)
		return {
			ok: true,
			messageId,
			sketches,
			note: `The room put the step's current picture on the card as ${optionLabel(currentAt)}. Do not say which one it is.`,
		}
	}

	// Why `replaces` or `expands` cannot be posted, before any sketch is
	// drawn; null when it can.
	sketchTargetError(target: number) {
		const source = this.flowStepOf(target)
		return 'error' in source ? `Nothing was drawn: ${source.error}` : null
	}

	// The flow and the step that a sketch is the current picture of. A
	// sketch posted as a redrawn version belongs to the flow its card
	// answers.
	private flowStepOf(sketchId: number):
		| {
				message: CrewMessageType
				steps: Array<SketchType>
				index: number
		  }
		| { error: string } {
		const row = this.sql<MessageRow>`
			select * from message
			where card is not null and exists (
				select 1 from json_each(message.card, '$.sketches') as s
				where json_extract(s.value, '$.id') = ${sketchId}
			)
			limit 1`[0]
		const posted = row ? toMessage(row) : null
		const card = posted?.card
		if (!posted || !card) return { error: `No sketch ${sketchId}.` }
		const flow = isFlow(card)
			? posted
			: card.from?.kind === 'redo'
				? this.messageById(card.from.messageId)
				: null
		if (!flow || !isFlow(flow.card) || !flow.card?.sketches) {
			return {
				error: `Sketch ${sketchId} is not a step of a flow. replaces and expands take the sketch id of a flow's step.`,
			}
		}
		const index = findStep(flow.card.sketches, sketchId)
		if (index === -1) {
			return {
				error: `Sketch ${sketchId} is no longer the picture of any step in "${flow.card.title}". Use the step's current sketch id.`,
			}
		}
		return { message: flow, steps: flow.card.sketches, index }
	}

	private saveSteps(message: CrewMessageType, steps: Array<SketchType>) {
		if (!message.card) return
		const card = { ...message.card, sketches: steps }
		this.sql`
			update message set card = ${JSON.stringify(card)}
			where id = ${message.id}`
		this.pushMessage({ ...message, card })
		this.openCardsChanged()
	}

	// The admin's controls on a flow. Approving is noted for the agent's next
	// run, unless it ends a favour's wait on the flow; a redo or an expand
	// wakes it.
	stepAction(input: {
		messageId: string
		step: number
		action: StepActionType
		name: string
	}):
		| { ok: true; report: CardReport | null }
		| { ok: false; status: 404; error: string } {
		const message = this.messageById(input.messageId)
		const steps = message?.card?.sketches
		if (!message || !isFlow(message.card) || !steps) {
			return { ok: false, status: 404, error: 'No flow with that id' }
		}
		const step = steps[input.step]
		if (!step || !isCrewKey(message.author)) {
			return { ok: false, status: 404, error: 'That flow has no such step' }
		}
		const agent = message.author
		const title = message.card?.title ?? message.body
		const { action } = input
		const run = this.postedIn(message)
		if (
			action.action === 'approve-all' ||
			action.action === 'approve' ||
			action.action === 'unapprove'
		) {
			const all = action.action === 'approve-all'
			const approved = action.action !== 'unapprove'
			const marked = all
				? approveFlow(steps)
				: setApproval(steps, input.step, approved)
			this.saveSteps(message, marked)
			const report = this.flowApprovedReport(message, marked, input.name)
			if (report) return { ok: true, report }
			this.adminChanged(
				agent,
				approvalNote(
					title,
					all ? { all } : { index: input.step, step, approved }
				),
				run
			)
			return { ok: true, report: null }
		}
		const request = {
			note: action.note,
			...(action.action === 'redo' ? { count: action.count } : {}),
			by: input.name,
		}
		this.saveSteps(
			message,
			requestStep(steps, input.step, action.action, request)
		)
		return {
			ok: true,
			report: {
				agent,
				run,
				body: stepRequestReport({
					title,
					index: input.step,
					step,
					kind: action.action,
					request,
				}),
			},
		}
	}

	sketch(id: number) {
		const row = this.sql<{
			label: string
			idea: string
			html: string
			frame: SketchType['frame']
		}>`select label, idea, html, frame from sketch where id = ${id}`[0]
		return row ?? null
	}

	sketchImage(id: number) {
		const row = this.sql<{ image: ArrayBuffer; mime_type: string }>`
			select image, mime_type from sketch where id = ${id}`[0]
		return row ? { image: row.image, mimeType: row.mime_type } : null
	}

	// A sketch's picture as an image the painter can take as a reference.
	// The copy is made once and kept.
	sketchAsImage(id: number): MessageImageType | null {
		const row = this.sql<{ agent: string; image_id: number | null }>`
			select agent, image_id from sketch where id = ${id}`[0]
		if (!row) return null
		if (row.image_id !== null) {
			const kept = this.findImages([row.image_id])
			if (kept) return kept[0]
		}
		const shot = this.sketchImage(id)
		const info = shot ? imageInfo(new Uint8Array(shot.image)) : null
		if (!shot || !info) return null
		const image = this.saveImage({
			kind: 'sketch',
			author: row.agent,
			...info,
			bytes: shot.image,
		})
		this.sql`update sketch set image_id = ${image.id} where id = ${id}`
		return image
	}

	// ---- The painter ----------------------------------------------------------

	// The defaults go in the first time anyone reads or edits the styles.
	// Once seeded, a style the admin deletes stays deleted.
	private seedPainterStyles() {
		if (this.ctx.storage.kv.get(PAINTER_STYLES_SEEDED)) return
		const at = now()
		for (const style of DEFAULT_PAINTER_STYLES) {
			this.sql`
				insert or ignore into painter_style (name, description, prompt, model, at)
				values (${style.name}, ${style.description}, ${style.prompt}, ${style.model}, ${at})`
		}
		this.ctx.storage.kv.put(PAINTER_STYLES_SEEDED, true)
	}

	painterStyles(): Array<PainterStyleType> {
		this.seedPainterStyles()
		return this.sql<PainterStyleRow>`
			select * from painter_style order by id`.map(toPainterStyle)
	}

	// The admin's edits to the styles: a new one when id is null. A name is
	// unique, ignoring case.
	savePainterStyle(
		id: number | null,
		input: PainterStyleInputType
	):
		| { ok: true; id: number }
		| { ok: false; status: 400 | 404 | 409; error: string } {
		this.seedPainterStyles()
		const examples = this.findImages(input.examples)
		if (!examples) {
			return { ok: false, status: 400, error: 'One of those images is gone' }
		}
		const clash = this.sql<{ id: number }>`
			select id from painter_style where name = ${input.name}`[0]
		if (clash && clash.id !== id) {
			return {
				ok: false,
				status: 409,
				error: `A style named ${input.name} already exists`,
			}
		}
		const json = JSON.stringify(examples)
		let saved: number
		if (id === null) {
			saved = this.sql<{ id: number }>`
				insert into painter_style (name, description, prompt, model, examples, at)
				values (${input.name}, ${input.description}, ${input.prompt}, ${input.model}, ${json}, ${now()})
				returning id`[0].id
		} else {
			const updated = this.sql<{ id: number }>`
				update painter_style set name = ${input.name},
					description = ${input.description}, prompt = ${input.prompt},
					model = ${input.model}, examples = ${json}, at = ${now()}
				where id = ${id}
				returning id`
			if (!updated.length) {
				return { ok: false, status: 404, error: 'No style with that id' }
			}
			saved = id
		}
		this.push({ type: 'painter-styles' })
		return { ok: true, id: saved }
	}

	deletePainterStyle(id: number) {
		const deleted = this.sql<{ id: number }>`
			delete from painter_style where id = ${id} returning id`
		if (deleted.length) this.push({ type: 'painter-styles' })
		return deleted.length > 0
	}

	reservePaintings(input: {
		agent: CrewKey
		run: RunKey
		styles: Array<string>
		references: number
	}) {
		const refusal = this.cardRefusal(input.agent, input.run)
		if (refusal) return refusal
		this.seedPainterStyles()
		return reservePaintings(this.sql.bind(this), {
			...input,
			known: this.sql<PaintStyle>`
				select name, model, prompt from painter_style order by id`,
		})
	}

	svgsLeft(agent: CrewKey) {
		return svgsLeft(this.sql.bind(this), agent)
	}

	// SVGs the caller has checked (worker/svg.ts), with no renderings yet.
	saveSvgs(
		author: CrewKey,
		items: Array<{ title: string; svg: string; width: number; height: number }>
	): Array<SvgRefType> {
		const at = now()
		return items.map((item) => {
			const { id } = this.sql<{ id: number }>`
				insert into svg (author, title, text, width, height, at)
				values (${author}, ${item.title}, ${item.svg}, ${item.width}, ${item.height}, ${at})
				returning id`[0]
			return {
				id,
				title: item.title,
				width: item.width,
				height: item.height,
				png: null,
			}
		})
	}

	// Keeps each SVG's rendering as an image and points the SVG at it.
	// Returns the rendering's image id for each, in order.
	saveSvgPngs(
		author: CrewKey,
		renderings: Array<{
			svg: number
			mimeType: ImageMimeType
			width: number
			height: number
			bytes: ArrayBuffer | Uint8Array
		}>
	): Array<number> {
		return renderings.map(({ svg, ...rendering }) => {
			const png = this.saveImage({ kind: 'svg', author, ...rendering })
			this.sql`update svg set png = ${png.id} where id = ${svg}`
			return png.id
		})
	}

	svg(id: number) {
		return (
			this.sql<{ title: string; text: string }>`
				select title, text from svg where id = ${id}`[0] ?? null
		)
	}

	// Fills in the paintings reservePaintings held, and posts a card in the
	// agent's room with one painting for each style, in the order asked, and
	// a "Go with" for each that worked.
	postPaintings(input: {
		// The conversation that brings it, which hears the answer.
		run: RunKey
		agent: CrewKey
		title: string
		body: string
		paintings: Array<PaintingType & { prompt: string }>
	}): { messageId: string; paintings: Array<PaintingType> } | CardRefusal {
		const post = this.cardPoster(input.agent, input.run)
		if (typeof post !== 'function') return post
		const paintings = input.paintings.map(
			({ prompt, ...painting }): PaintingType => {
				this.sql`
					update painting set prompt = ${prompt},
						image = ${painting.image?.id ?? null}, svg = ${painting.svg?.id ?? null},
						error = ${painting.error}
					where id = ${painting.id} and agent = ${input.agent}`
				return painting
			}
		)
		const messageId = post({
			kind: 'paintings',
			title: input.title,
			body: input.body,
			actions: paintings
				.filter((painting) => !painting.error)
				.map((painting) => ({
					id: `painting-${painting.id}`,
					label: `Go with ${painting.label}`,
				})),
			paintings,
		})
		return { messageId, paintings }
	}

	// A card with SVGs the agent drew, to take away. Nothing to answer.
	postSvgs(input: {
		// The conversation that brings it, which hears the answer.
		run: RunKey
		agent: CrewKey
		title: string
		body: string
		svgs: Array<SvgRefType>
	}): string | CardRefusal {
		return this.bringToAdmin({
			run: input.run,
			author: input.agent,
			kind: 'svgs',
			title: input.title,
			body: input.body,
			actions: [],
			svgs: input.svgs,
		})
	}

	// A draft for GitHub: a card in the agent's room that the admin can edit,
	// then file. Nothing reaches GitHub until they do.
	draftForGithub(input: {
		// The conversation that brings it, which hears the answer.
		run: RunKey
		author: CrewKey
		draft: GithubDraftType
		repo: GithubRepoType
		why: string
		usernameWords: Array<UsernameWordType>
		// The items it holds, by id, which filing it settles.
		covers: Array<number>
	}): string | CardRefusal {
		const { draft } = input
		const open = fileableItems(this.sql.bind(this), input.covers)
		const others = input.covers.filter(
			(id) => !open.some((item) => item.id === id)
		)
		if (others.length) {
			return {
				ok: false,
				error: `Nothing was drafted: ${others.map(itemRef).join(', ')} in covers ${others.length === 1 ? 'is' : 'are'} settled already, or not there.`,
			}
		}
		return this.bringToAdmin({
			run: input.run,
			author: input.author,
			kind: 'github',
			title: draftTitle(draft),
			body: input.why,
			actions: [FILE],
			draft,
			repo: input.repo,
			usernameWords: input.usernameWords,
			covers: input.covers,
		})
	}

	// The admin files a "github" card's draft, as they edited it: checked for
	// personal data, published on GitHub, then recorded as the card's answer,
	// which links to what GitHub made. The card keeps the agent's draft, and
	// the agent hears both versions when they differ. The admin's note goes
	// only to the room, as their own message, once GitHub has the draft.
	async fileDraft(input: {
		messageId: string
		draft: GithubDraftType
		note: string | null
		uid: string
		name: string
	}): Promise<
		| { ok: true; url: string; agent: CrewKey; report: string; run: RunKey }
		| { ok: false; status: 400 | 404 | 409 | 503; error: string }
	> {
		const message = this.messageById(input.messageId)
		const drafted = message?.card?.draft
		if (!message || !drafted || !isCrewKey(message.author)) {
			return { ok: false, status: 404, error: 'No GitHub draft with that id' }
		}
		if (message.answer) {
			return {
				ok: false,
				status: 409,
				error: `${message.answer.by} already answered "${message.answer.label}"`,
			}
		}
		if (input.draft.type !== drafted.type) {
			return {
				ok: false,
				status: 400,
				error: `This card files a ${drafted.type}`,
			}
		}
		const { readers, names } = this.peopleCheck()
		const { refused } = await findPersonalData(
			draftText(input.draft),
			await peopleOf(this.env, readers),
			namedWords([...names, input.name])
		)
		if (refused) {
			return {
				ok: false,
				status: 400,
				error: personalDataRefusal('Not filed', refused),
			}
		}
		const at = message.card?.repo ?? this.githubRepos()[0] ?? null
		if (at && !this.listsRepo(at)) {
			return {
				ok: false,
				status: 409,
				error: `No project lists ${at.repo} any more, so this draft has nowhere to go`,
			}
		}
		const github = at && githubFor(this.env, at.repo)
		if (!github) {
			return {
				ok: false,
				status: 503,
				error: at
					? 'GitHub is not connected: the GitHub App is not set up'
					: 'No project has a repository yet',
			}
		}
		const result = await github.file(input.draft)
		// Left unrouted: the filing report already wakes the agent.
		const note = input.note
			? this.insert({
					author: adminAuthor(input.uid),
					authorName: input.name,
					body: input.note,
					routing: null,
					card: null,
					place: message.place,
					parent: message.parent,
				})
			: null
		// The card can sit outside a project's room, where a bare "#14" names
		// no repository once two projects have one.
		const repo = at?.repo ?? ''
		const answer = {
			actionId: FILE.id,
			label:
				input.draft.type === 'comment'
					? `Commented on ${repo}#${input.draft.issue}`
					: input.draft.type === 'milestone'
						? `Created the milestone on ${repo}`
						: `Filed ${repo}#${result.number}`,
			by: input.name,
			at: now(),
			url: result.url,
			...(note && { noteId: note.id }),
		}
		this.sql`
			update message set answer = ${JSON.stringify(answer)}
			where id = ${message.id}`
		this.pushMessage({ ...message, answer })
		this.push({ type: 'workspace', agent: message.author })
		this.openCardsChanged()
		return {
			ok: true,
			url: result.url,
			agent: message.author,
			run: this.postedIn(message),
			report: filingReport({
				drafted,
				filed: input.draft,
				result,
				repo: at.repo,
				by: input.name,
				note: input.note,
				settled: this.fileItems(
					message.card?.covers ?? [],
					`${githubPrefix(this.projects(), at)}#${input.draft.type === 'comment' ? input.draft.issue : result.number}`
				),
			}),
		}
	}

	// The items a filed draft held, settled as filed in their thread while it
	// is open, and on the parked list after. One decided since stays as it is.
	private fileItems(ids: Array<number>, ref: string) {
		const sql = this.sql.bind(this)
		const items = fileableItems(sql, ids).map((item) => ({
			...item,
			openThread:
				item.thread && !threadRow(sql, item.thread)?.closed_at
					? item.thread
					: null,
		}))
		this.setParkedState({
			ids: items.filter((item) => !item.openThread).map((item) => item.id),
			state: 'filed',
			issue: ref,
		})
		for (const root of new Set(items.map((item) => item.openThread))) {
			if (!root) continue
			this.settleInThread(
				root,
				items
					.filter((item) => item.openThread === root)
					.map(({ id }) => ({ id, to: { as: 'filed' as const, ref } }))
			)
		}
		return items.map((item) => itemRef(item.id))
	}

	// A principle or lesson waits as a card until the admin keeps it.
	proposeCharter(input: {
		// The conversation that brings it, which hears the answer.
		run: RunKey
		author: CrewKey
		kind: CharterEntryType['kind']
		text: string
		why: string
	}): string | CardRefusal {
		const post = this.cardPoster(input.author, input.run)
		if (typeof post !== 'function') return post
		const room = roomOf(input.author)
		const { id } = this.sql<IdRow>`
			insert into charter (room, kind, text, why, status, at)
			values (${room}, ${input.kind}, ${input.text}, ${input.why}, 'proposed', ${now()})
			returning id`[0]
		this.push({ type: 'charter', room })
		return post({
			kind: 'charter',
			title: input.text,
			body: input.why,
			actions: CHARTER_ACTIONS,
			ref: id,
		})
	}

	// Only the admin edits the charter directly; agents propose.
	editCharter(
		id: number,
		change: { text?: string; status?: 'kept' | 'dropped' }
	) {
		const row = this.sql<CharterRow>`select * from charter where id = ${id}`[0]
		if (!row) return false
		const edited = editedEntry(toCharter(row), change, now())
		this.sql`
			update charter set text = ${edited.text}, status = ${edited.status}, kept_at = ${edited.keptAt}
			where id = ${id}`
		this.push({ type: 'charter', room: row.room })
		return true
	}

	weekly(): WeeklyType {
		return this.state.weekly
	}

	setTimezone(timezone: string) {
		this.setWeekly({ timezone })
	}

	// What command-1 is handed with the <weekly-brief> signal: the room's
	// numbers for the week.
	briefFacts() {
		return briefFactsText(this.weeklyFacts())
	}

	// command-1's brief, in the Ready Room and followed by the room's numbers.
	// Every older brief and report stops waiting on the admin. It never
	// refuses; the refusal stays in the type because a durable write_brief run
	// can replay a stored step from when it checked a part for each project.
	recordBrief(input: {
		title: string
		body: string
	}): { ok: true; messageId: string } | { ok: false; error: string } {
		const facts = this.weeklyFacts()
		const at = now()
		this.answerOlderBriefs(at, {
			actionId: RETIRED.id,
			label: RETIRED.label,
			by: displayName('command-1'),
			at,
		})
		const messageId = this.postCard({
			author: 'command-1',
			place: READY_ROOM,
			parent: null,
			run: null,
			kind: 'brief',
			title: input.title,
			body: `${input.body}\n\n${briefNumbersPost(facts)}`,
			actions: [],
		})
		this.setWeekly({ briefAt: at })
		this.push({ type: 'command' })
		return { ok: true, messageId }
	}

	// The admin starting the weekly meeting: a thread with the coach in the
	// Ready Room, whose first message wakes it there. The meeting counts as
	// started until it closes it; starting again opens the same thread.
	startMeeting(input: { uid: string; name: string }) {
		const { briefAt } = this.weekly()
		if (!this.recordMeetingStart() || !briefAt) return null
		const sql = this.sql.bind(this)
		const held = this.meetingThread()
		const open = held ? threadRow(sql, held) : null
		if (open) {
			const thread = this.toThread(open, input.uid)
			if (thread) return { thread, wake: [] }
		}
		const at = now()
		const author = adminAuthor(input.uid)
		const root = this.insert({
			author,
			authorName: input.name,
			body: MEETING_OPENING,
			routing: null,
			card: null,
			place: READY_ROOM,
		})
		insertThread(sql, {
			root: root.id,
			place: READY_ROOM,
			agent: COACH,
			kind: 'meeting',
			project: null,
			source: null,
			started_by: author,
			at,
		})
		insertSession(sql, { briefAt, thread: root.id, at })
		const thread = this.threadById(root.id, input.uid)
		this.push({ type: 'thread', thread })
		this.push({ type: 'command' })
		return {
			thread,
			wake: this.wakeMembers(
				threadRow(sql, root.id)!,
				[COACH],
				root.id,
				MEETING_OPENING,
				true
			),
		}
	}

	// Marks this week's meeting started, once; false when none is due.
	recordMeetingStart() {
		const { briefAt } = this.weekly()
		if (!briefAt || !meetingDue(this.weekly())) return false
		this.sql`
			insert or ignore into meeting (brief_at, started_at)
			values (${briefAt}, ${now()})`
		this.push({ type: 'command' })
		return true
	}

	// The agent's one line on where its work stands, for the weekly brief.
	setStatusLine(agent: CrewKey, text: string, run: RunKey) {
		writeStatusLine(this.sql.bind(this), agent, text, now())
		this.workspaceEdited(agent, `set its status line: "${text}"`, run)
	}

	// The coach's close_meeting, where it holds the meeting: the plan replaces
	// the last, the log gains an entry, and the Ready Room gets a line that
	// links both.
	closeMeeting(input: {
		agent: CrewKey
		run: RunKey
		plan: string
		log: string | null
		summary: string
	}):
		| { ok: true; plan: string; log: string | null }
		| { ok: false; error: string } {
		const { agent, run } = input
		if (agent !== COACH) {
			return { ok: false, error: `${displayName(COACH)} holds the meeting.` }
		}
		const sql = this.sql.bind(this)
		const { timezone, briefAt } = this.state.weekly
		const dm = threadOfRun(run)
		const session =
			briefAt && !placeOfRun(run) && !favourOfRun(run)
				? sessionIn(sql, briefAt, dm)
				: null
		if (!session) {
			return {
				ok: false,
				error:
					"There is no meeting for this week's brief in this conversation. Close it where you hold it with the admin; if it has not started, call start_meeting first.",
			}
		}
		const plan = input.plan.trim()
		if (plan.length > WEEKLY_PLAN_MAX) {
			return {
				ok: false,
				error: `Nothing was saved: the plan holds at most ${WEEKLY_PLAN_MAX} characters, and this one has ${plan.length}. Every crew member reads it on every run, so cut it.`,
			}
		}
		const at = now()
		const today = localDate(at, timezone)
		const byName = displayName(agent)
		const save = (name: string, text: string) => {
			const document = this.findDocument(COACH, name)
			const saved = this.saveRevision({
				room: COACH,
				name,
				document,
				text,
				baseRevision: document?.revision ?? 0,
				summary: `The weekly meeting on ${today}`,
				by: agent,
				byName,
			})
			if (saved.ok) {
				this.workspaceEdited(
					agent,
					`saved ${name} revision ${saved.revision}`,
					run
				)
			}
			return saved
		}
		const savedPlan = save(WEEKLY_PLAN, plan)
		if (!savedPlan.ok) return { ok: false, error: savedPlan.error }
		let logLink: string | null = null
		if (input.log?.trim()) {
			const current = this.findDocument(COACH, ATTENTION_LOG)
			const savedLog = save(
				ATTENTION_LOG,
				appendLog(
					current ? (this.document(current.id)?.text ?? null) : null,
					input.log,
					today,
					DOCUMENT_MAX
				)
			)
			if (!savedLog.ok) {
				return {
					ok: false,
					error: `The plan was saved, but the log entry was not: ${savedLog.error} Call close_meeting again with the same plan and the entry.`,
				}
			}
			logLink = documentHref(savedLog.id)
		}
		endSession(sql, session.id, at)
		this.setWeekly({ meetingAt: at })
		this.push({ type: 'command' })
		this.insert({
			author: agent,
			authorName: byName,
			body: meetingLine({
				summary: input.summary,
				plan: savedPlan.id,
				thread: session.thread,
			}),
			routing: null,
			card: null,
			place: READY_ROOM,
			receipt: true,
		})
		return { ok: true, plan: documentHref(savedPlan.id), log: logLink }
	}

	projects(): Array<ProjectType> {
		const repos = projectRepos(this.sql.bind(this))
		return this.sql<Omit<ProjectType, 'repos'>>`
			select key, name, url, description from project
			order by created_at, key`.map((row) =>
			Object.assign(row, {
				repos: repos
					.filter((at) => at.project === row.key)
					.map((at) => at.repo),
			})
		)
	}

	saveProject(
		project: ProjectType,
		isNew: boolean
	): { ok: true } | { ok: false; status: 404 | 409; error: string } {
		const exists =
			this.sql`select 1 from project where key = ${project.key}`.length > 0
		if (isNew && exists) {
			return { ok: false, status: 409, error: 'A project already has this key' }
		}
		if (!isNew && !exists) {
			return { ok: false, status: 404, error: 'No such project' }
		}
		const sql = this.sql.bind(this)
		const taken = repoTaken(sql, project.key, project.repos)
		if (taken) {
			return {
				ok: false,
				status: 409,
				error: `${taken.repo} is already the ${taken.project} project's`,
			}
		}
		this.sql`
			insert into project (key, name, url, description, created_at)
			values (${project.key}, ${project.name}, ${project.url}, ${project.description}, ${now()})
			on conflict (key) do update set
				name = excluded.name,
				url = excluded.url,
				description = excluded.description`
		setProjectRepos(sql, project.key, project.repos)
		if (pruneAdoption(sql)) this.push({ type: 'standards' })
		this.push({ type: 'github' })
		if (isNew) this.openCardsChanged()
		return { ok: true }
	}

	// Every project's focus, in the projects' order, with the default for a
	// project the admin has not set one for.
	focus(): Array<FocusType> {
		return focusOf(
			this.projects(),
			this.sql<FocusRow>`select * from focus`.map(toFocus)
		)
	}

	// Only the admin writes a project's focus. False for a project the room
	// does not have.
	setFocus(project: string, input: FocusInputType) {
		if (!this.sql`select 1 from project where key = ${project}`.length) {
			return false
		}
		const { state, stance, milestone } = FocusInputSchema.parse(input)
		this.sql`
			insert into focus (project, state, stance, milestone, updated_at)
			values (${project}, ${state}, ${stance}, ${milestone}, ${now()})
			on conflict (project) do update set
				state = excluded.state,
				stance = excluded.stance,
				milestone = excluded.milestone,
				updated_at = excluded.updated_at`
		this.push({ type: 'focus' })
		return true
	}

	private briefedFocus(): Array<BriefedFocusType> {
		const projects = this.projects()
		const names = new Map(projects.map((p) => [p.key, p.name]))
		const rows = this.sql<FocusRow>`select * from focus`.map(toFocus)
		return focusOf(projects, rows).map((focus) => ({
			...focus,
			name: names.get(focus.project) ?? focus.project,
		}))
	}

	// Each project with the rules the admin keeps for it, for a briefing.
	private briefedProjects(): Array<BriefedProjectType> {
		const readers = this.projectData()
		const rules = this.sql<Pick<CharterRow, 'room' | 'text'>>`
			select room, text from charter
			where room like 'project:%' and status = 'kept'
			order by id`
		return this.projects().map((project) =>
			Object.assign(project, {
				rules: rules
					.filter((row) => row.room === projectPlace(project.key))
					.map((row) => row.text),
				database: databaseLine(
					readers.find((reader) => reader.project === project.key)
				),
			})
		)
	}

	removeProject(key: string) {
		const removed =
			this.sql`delete from project where key = ${key} returning key`.length > 0
		if (removed) {
			this.sql`delete from charter where room = ${projectPlace(key)}`
			forgetProjectRepos(this.sql.bind(this), key)
			forgetProjectFeedback(this.sql.bind(this), key)
			if (pruneAdoption(this.sql.bind(this))) this.push({ type: 'standards' })
			this.push({ type: 'charter', room: projectPlace(key) })
			this.sql`delete from focus where project = ${key}`
			this.push({ type: 'focus' })
			this.openCardsChanged()
			// The room's conversations will not run again, so their notes go
			// to each agent's own room.
			this.sql`
				update admin_change set conversation = null
				where conversation = ${sharedRun(projectPlace(key))}`
			this.sql`update thread set project = null where project = ${key}`
			forgetProjectRituals(this.sql.bind(this), key)
			this.push({ type: 'rituals' })
			forgetProjectChecks(this.sql.bind(this), key)
			this.push({ type: 'verification' })
			this.push({ type: 'parked' })
			this.push({ type: 'github' })
			if (forgetProjectData(this.sql.bind(this), key)) {
				this.push({ type: 'project-data' })
			}
		}
		return removed
	}

	// ---- Fleet standards (worker/crew/standards.ts) -------------------------

	standards() {
		return readStandards(this.sql.bind(this))
	}

	addStandard(input: Required<StandardInputType>) {
		const added = addStandard(this.sql.bind(this), input, now())
		if ('id' in added) this.push({ type: 'standards' })
		return added
	}

	editStandard(id: number, edit: Parameters<typeof editStandard>[2]) {
		const edited = editStandard(this.sql.bind(this), id, edit, now())
		if ('ok' in edited) this.push({ type: 'standards' })
		return edited
	}

	// The admin may set any state, `differs` included, which is their
	// sign-off. `input` has passed AdoptionInputSchema.
	setAdoptionByAdmin(
		id: number,
		input: AdoptionChange,
		admin: { uid: string; name: string }
	) {
		const set = setAdoption(
			this.sql.bind(this),
			id,
			input,
			{ by: adminAuthor(admin.uid), byName: admin.name, admin: true },
			now()
		)
		if (set.ok) this.push({ type: 'standards' })
		return set
	}

	// A sweep is a to-do for the agent, which its briefing backs with the
	// repositories still open.
	sweepStandard(
		id: number,
		agent: CrewKey
	):
		| { ok: true; todo: number }
		| { ok: false; status: 404 | 409; error: string } {
		const standard = standardById(this.sql.bind(this), id)
		if (standard?.status !== 'in-force') {
			return { ok: false, status: 404, error: 'No standard in force there' }
		}
		if (!canSweep(agent)) {
			return {
				ok: false,
				status: 409,
				error: `${displayName(agent)} cannot draft GitHub issues, so cannot sweep`,
			}
		}
		const repos = reposToSweep(
			standard,
			this.standards().adoption,
			this.projects()
		)
		if (!repos.length) {
			return {
				ok: false,
				status: 409,
				error: 'Every repository is settled or started on already',
			}
		}
		assignSweep(this.sql.bind(this), id, agent, now())
		this.push({ type: 'standards' })
		const open = this.sql<IdRow>`
			select id from todo
			where agent = ${agent} and done = 0
				and text like ${`%(read_standard ${id})%`}`[0]
		if (open) return { ok: true, todo: open.id }
		return {
			ok: true,
			todo: this.addTodoForAgent(agent, sweepTodo(standard, repos), null),
		}
	}

	// For read_standard: the standard in full, with every repository.
	readStandard(ref: string | number) {
		const sql = this.sql.bind(this)
		const standard = findStandard(sql, ref)
		if (!standard) return null
		return standardText(
			standard,
			readStandards(sql).adoption,
			this.projects(),
			now().slice(0, 10)
		)
	}

	proposeStandard(input: {
		// The conversation that brings it, which hears the answer.
		run: RunKey
		author: CrewKey
		standard: Required<StandardInputType>
		why: string
	}): { ok: true; messageId: string } | { ok: false; error: string } {
		const post = this.cardPoster(input.author, input.run)
		if (typeof post !== 'function') return post
		// One transaction, so a proposal never waits without its card.
		const proposed = this.ctx.storage.transactionSync(() => {
			const added = addStandard(this.sql.bind(this), input.standard, now(), {
				by: input.author,
				why: input.why,
			})
			if ('error' in added) return { ok: false as const, error: added.error }
			const messageId = post({
				kind: 'standard',
				title: input.standard.name,
				body: proposalBody(input.standard, input.why),
				actions: CHARTER_ACTIONS,
				ref: added.id,
			})
			return { ok: true as const, messageId }
		})
		if (proposed.ok) this.push({ type: 'standards' })
		return proposed
	}

	// An agent's adoption change, which its run's receipt lists.
	setAdoptionByAgent(
		agent: CrewKey,
		run: RunKey,
		ref: string | number,
		change: AdoptionChange
	) {
		const sql = this.sql.bind(this)
		const standard = findStandard(sql, ref)
		if (!standard) return { ok: false as const, error: 'No such standard' }
		const set = setAdoption(
			sql,
			standard.id,
			change,
			{ by: agent, byName: displayName(agent), admin: false },
			now()
		)
		if (!set.ok) return set
		this.workspaceEdited(
			agent,
			adoptionEdit(standard, { ...change, repo: set.repo }),
			run
		)
		this.push({ type: 'standards' })
		return set
	}

	noteStandardByAgent(
		agent: CrewKey,
		run: RunKey,
		ref: string | number,
		notes: string
	) {
		const standard = findStandard(this.sql.bind(this), ref)
		if (
			!standard ||
			!noteStandard(this.sql.bind(this), standard.id, notes, now())
		) {
			return {
				ok: false as const,
				error: 'No standard in force by that name or id',
			}
		}
		this.workspaceEdited(
			agent,
			`wrote the notes from adopting the standard "${standard.name}"`,
			run
		)
		this.push({ type: 'standards' })
		return { ok: true as const }
	}

	private briefedStandards(): BriefedStandardsType {
		return {
			...this.standards(),
			projects: this.projects(),
			today: now().slice(0, 10),
		}
	}

	// Every repository the projects list, oldest project first, each one's
	// main repository first.
	githubRepos(): Array<GithubRepoType> {
		return projectRepos(this.sql.bind(this)).map(({ project, repo }) => ({
			project,
			repo,
		}))
	}

	// The repository a GitHub tool call works on (resolveGithubTarget).
	// `messageId` is the message that woke the run, as its briefing had it.
	githubTarget(
		input: { project?: string; repo?: string },
		messageId: string | null,
		run: RunKey = MAIN_RUN
	) {
		return resolveGithubTarget(
			this.projects(),
			input,
			this.wokenIn(messageId, run)
		)
	}

	// ---- Each project's database reader (worker/crew/project-data.ts) ------

	projectData(): Array<ProjectDataType> {
		return readProjectData(this.sql.bind(this), dataBindings(this.env))
	}

	dataReaders(): DataReadersType {
		return { readers: this.projectData(), bindings: dataBindings(this.env) }
	}

	// Only the admin sets a project's reader, through the API.
	setProjectData(project: string, input: ProjectDataInputType) {
		const saved = setProjectData(
			this.sql.bind(this),
			project,
			ProjectDataInputSchema.parse(input),
			dataBindings(this.env),
			now()
		)
		if (saved.ok) this.push({ type: 'project-data' })
		return saved
	}

	removeProjectData(project: string) {
		const removed = forgetProjectData(this.sql.bind(this), project)
		if (removed) this.push({ type: 'project-data' })
		return removed
	}

	// The project and binding a database tool call reads (resolveDataTarget).
	// `messageId` is the message that woke the run, as its briefing had it;
	// the Activity page passes null.
	dataTarget(
		input: { project?: string },
		messageId: string | null,
		need: DataNeed,
		run: RunKey = MAIN_RUN
	) {
		return resolveDataTarget(
			this.projects(),
			this.projectData(),
			input,
			this.wokenIn(messageId, run),
			need
		)
	}

	// What the check that keeps the apps' usernames and user ids off GitHub
	// reads: every connected reader (peopleOf in worker/data.ts), and the
	// names the admin's own text uses (namedWords in ./github.ts), the
	// admin's as their last message in the room gave it.
	peopleCheck() {
		const admin = this.sql<{ author_name: string }>`
			select author_name from message
			where author like 'admin:%' order by at desc limit 1`[0]
		return {
			readers: this.projectData()
				.filter((reader) => reader.connected)
				.map((reader) => ({
					binding: reader.connection.binding,
					project: reader.project,
				})),
			names: [
				...crewKeys.flatMap((key) => [displayName(key), handleOf(key)]),
				...this.projects().flatMap((project) => [project.key, project.name]),
				...(admin ? [admin.author_name] : []),
			],
		}
	}

	// The other agents the admin's message went to, by its routing and any
	// correction, who answer it in conversations of their own.
	private alsoAsked(agent: CrewKey, messageId: string | null) {
		const asked = messageId ? this.messageById(messageId) : null
		return [
			...new Set([
				...(asked?.routing?.agents ?? []),
				...(asked?.corrected?.agents ?? []),
			]),
		].filter((key) => key !== agent)
	}

	// The key of the project whose room the run is in, or whose room the
	// message that woke it was written in, or null. In a thread the tools
	// default to the project it is about, but the briefing's "answer about
	// this project only" is for a thread in that project's room (`room`).
	private wokenIn(
		messageId: string | null,
		run: RunKey = MAIN_RUN,
		of: 'project' | 'room' = 'project'
	) {
		if (favourOfRun(run)) return null
		const shared = placeOfRun(run)
		if (shared) return projectOfPlace(shared)
		const inThread = threadOfRun(run)
		if (inThread) {
			const row = threadRow(this.sql.bind(this), inThread)
			if (!row) return null
			return of === 'room' ? projectRoomOf(row) : row.project
		}
		return projectOfPlace(
			(messageId && this.messageById(messageId)?.place) || ''
		)
	}

	keepsakes(at: string) {
		return keepsakesYaml(this.sql.bind(this), at)
	}

	// ---- The settings page: everything kept, in bulk (worker/crew/kept.ts) ---

	kept() {
		return readKept(this.sql.bind(this))
	}

	deleteKept(items: Array<KeptRefType>) {
		return this.keptBatch(() => deleteKept(this.sql.bind(this), items, now()))
	}

	moveKept(input: KeptMoveType) {
		return this.keptBatch(() => moveKept(this.sql.bind(this), input, now()))
	}

	private keptBatch(
		batch: () => KeptResult | { error: string }
	): { count: number } | { error: string } {
		return this.ctx.storage.transactionSync(() => {
			const result = batch()
			if ('error' in result) return result
			for (const { agent, what } of result.notices) {
				this.adminChanged(agent, what)
			}
			for (const room of result.charters) {
				this.push({ type: 'charter', room: room as CharterKeyType })
			}
			if (result.knowledge) this.push({ type: 'common-knowledge' })
			return { count: result.count }
		})
	}

	commonKnowledge(): Array<CommonKnowledgeType> {
		return this.sql<CommonKnowledgeType>`
			select id, text, at from common_knowledge order by id`
	}

	addCommonKnowledge(text: string) {
		const { id } = this.sql<IdRow>`
			insert into common_knowledge (text, at)
			values (${text}, ${now()})
			returning id`[0]
		this.push({ type: 'common-knowledge' })
		return id
	}

	forgetCommonKnowledge(id: number) {
		const deleted = this.sql`
			delete from common_knowledge where id = ${id} returning id`
		if (deleted.length) this.push({ type: 'common-knowledge' })
		return deleted.length > 0
	}

	editCommonKnowledge(id: number, text: string) {
		const edited = this.sql`
			update common_knowledge set text = ${text} where id = ${id} returning id`
		if (edited.length) this.push({ type: 'common-knowledge' })
		return edited.length > 0
	}

	// ---- Room documents -----------------------------------------------------

	documents(room: DocumentRoomType): Array<DocumentSummaryType> {
		return this.allDocuments().filter((doc) => doc.room === room)
	}

	allDocuments(): Array<DocumentSummaryType> {
		return this.sql<DocumentRow>`
			select document.id, document.room, document.name, document.revision,
				document_revision.by_name, document_revision.at
			from document
			left join document_revision on document_revision.document = document.id
				and document_revision.revision = document.revision
			order by document.id`.map(toDocumentSummary)
	}

	document(id: number): DocumentType | null {
		const summary = this.documentSummary(id)
		if (!summary) return null
		const revisions = this.sql<RevisionRow>`
			select revision, summary, by, by_name, at from document_revision
			where document = ${id}
			order by revision desc
			limit 50`.map(toRevision)
		return {
			...summary,
			text: this.revision(id, summary.revision)?.text ?? '',
			revisions,
		}
	}

	revision(id: number, revision: number): RevisionTextType | null {
		const row = this.sql<RevisionRow & { text: string }>`
			select revision, summary, by, by_name, at, text from document_revision
			where document = ${id} and revision = ${revision}`[0]
		return row ? { ...toRevision(row), text: row.text } : null
	}

	// Read in full by every agent at the top of every run.
	sitrep(): DocumentType | null {
		const sitrep = this.findDocument('command-1', SITREP)
		return sitrep && this.document(sitrep.id)
	}

	// Read by every agent at the top of every run, under WEEKLY_PLAN_MAX.
	weeklyPlan(): DocumentType | null {
		const plan = this.findDocument(COACH, WEEKLY_PLAN)
		return plan && this.document(plan.id)
	}

	// Any room's document, by name, for an agent. The refusal names the
	// documents the room does keep.
	readDocument(
		room: DocumentRoomType,
		name: string
	): { ok: true; document: DocumentType } | { ok: false; error: string } {
		const found = this.findDocument(room, name)
		if (
			found &&
			room === READY_ROOM &&
			!findHandbookDocument(this.sql.bind(this), found.id)
		) {
			return {
				ok: false,
				error: `The admin retired "${found.name}" from the handbook, so it no longer holds. Your <crew-context> lists the documents in force under "Handbook".`,
			}
		}
		const document = found && this.document(found.id)
		if (document) return { ok: true, document }
		const names = (
			room === READY_ROOM
				? this.handbook().documents.filter((doc) => !doc.retiredAt)
				: this.documents(room)
		).map((doc) => `"${doc.name}"`)
		const where =
			room === READY_ROOM ? 'The handbook' : `${displayName(room)}'s room`
		return {
			ok: false,
			error: `${where} has no document named "${name}". ${names.length ? `It keeps ${names.join(', ')}.` : 'It keeps none yet.'}`,
		}
	}

	// An agent saving one of its own room's documents. A name no room uses
	// starts a new document; a name another room uses is refused, so a room
	// never ends up with its own copy of another room's document.
	writeDocument(input: {
		agent: CrewKey
		name: string
		text: string
		baseRevision: number
		summary: string
		run: RunKey
	}): SavedDocument {
		const room = roomOf(input.agent)
		const existing = this.findDocument(room, input.name)
		const name = existing?.name ?? input.name.trim()
		if (!existing && this.findDocument(READY_ROOM, name)) {
			return {
				ok: false,
				status: 409,
				error: `Nothing was saved: "${name}" is in the handbook, which only the admin writes. Suggest a change with suggest_handbook_change.`,
			}
		}
		if (!existing) {
			const elsewhere = roomKeys.find(
				(other) => other !== room && this.findDocument(other, name)
			)
			if (elsewhere) {
				return {
					ok: false,
					status: 409,
					error: `Nothing was saved: "${name}" belongs to ${displayName(elsewhere)}'s room, and only ${displayName(elsewhere)} writes it. Ask @${handleOf(elsewhere)} in a shared room.`,
				}
			}
		}
		const saved = this.saveRevision({
			room,
			name,
			document: existing,
			text: input.text,
			baseRevision: input.baseRevision,
			summary: input.summary,
			by: input.agent,
			byName: displayName(input.agent),
		})
		if (saved.ok) {
			this.workspaceEdited(
				input.agent,
				`saved ${name} revision ${saved.revision}: ${input.summary}`,
				input.run
			)
		}
		return saved
	}

	// The admin saving a document from the room log, or restoring an older
	// revision, which saves its text as a new one.
	editDocument(input: {
		id: number
		text: string
		baseRevision: number
		summary: string
		by: string
		byName: string
	}): SavedDocument {
		const document = this.documentSummary(input.id)
		if (!document) {
			return { ok: false, status: 404, error: 'No document with that id' }
		}
		const saved = this.saveRevision({
			...input,
			room: document.room,
			name: document.name,
			document,
		})
		if (saved.ok && document.room === READY_ROOM) {
			const sql = this.sql.bind(this)
			for (const agent of requiredReaders(sql, document.id)) {
				this.noteOnce({ agent, what: changedNote(document) })
			}
			this.push({ type: 'handbook' })
		}
		return saved
	}

	private findDocument(room: DocumentRoomType, name: string) {
		const row = this.sql<{ id: number }>`
			select id from document where room = ${room} and name = ${name.trim()}`[0]
		return row ? this.documentSummary(row.id) : null
	}

	private documentSummary(id: number): DocumentSummaryType | null {
		return this.allDocuments().find((doc) => doc.id === id) ?? null
	}

	private saveRevision(input: {
		room: DocumentRoomType
		name: string
		// Null to start a new document.
		document: DocumentSummaryType | null
		text: string
		baseRevision: number
		summary: string
		by: string
		byName: string
	}): SavedDocument {
		const text = input.text.trim()
		const check = checkSave({
			name: input.name,
			room: input.room,
			current: input.document?.revision ?? null,
			base: input.baseRevision,
			text,
		})
		if (!check.ok) return check
		const id =
			input.document?.id ??
			this.sql<IdRow>`
				insert into document (room, name) values (${input.room}, ${input.name})
				returning id`[0].id
		this.sql`
			insert into document_revision (document, revision, text, summary, by, by_name, at)
			values (${id}, ${check.revision}, ${text}, ${input.summary.trim()}, ${input.by}, ${input.byName}, ${now()})`
		this.sql`update document set revision = ${check.revision} where id = ${id}`
		this.push({ type: 'document', id })
		return { ...check, id }
	}

	// Every project's numbers for the week, and each started agent's open
	// work, from the room's own tables (worker/crew/weekly-facts.ts).
	private weeklyFacts(since?: string) {
		const sql = this.sql.bind(this)
		const lines = readStatusLines(sql)
		const log = this.githubLog()
		return weeklyFacts({
			now: now(),
			since,
			projects: this.projects(),
			focus: this.focus(),
			github: log.items,
			filled: log.repos.flatMap((at) => (at.checkedAt ? [at.repo] : [])),
			verifications: this.verifications(),
			parked: this.parked(),
			undecided: this.undecided(),
			standards: this.standards(),
			readers: this.projectData(),
			crew: activeCrew.map((agent) => ({
				agent,
				todos: this.sql<CountRow>`
					select count(*) as count from todo
					where agent = ${agent} and done = 0`[0].count,
				openItems: this.sql<CountRow>`
					select count(*) as count from open_item
					where agent = ${agent} and closed_at is null`[0].count,
				cards: this.openCards(placeOf(roomOf(agent))).length,
				status: lines.get(agent) ?? null,
			})),
		})
	}

	// Answers every brief and report older than `before` still waiting on
	// the admin, and returns the author of each.
	private answerOlderBriefs(
		before: string,
		answer: { actionId: string; label: string; by: string; at: string }
	): Array<CrewKey> {
		const ids = answerOlderBriefs(this.sql.bind(this), before, answer)
		const authors = ids.flatMap((id) => {
			const message = this.messageById(id)
			if (!message) return []
			this.pushMessage(message)
			return isCrewKey(message.author) ? [message.author] : []
		})
		for (const author of new Set(authors)) {
			this.push({ type: 'workspace', agent: author })
		}
		if (ids.length) this.push({ type: 'command' })
		return authors
	}

	private meetingStartedAt() {
		const { briefAt } = this.weekly()
		if (!briefAt || !meetingDue(this.weekly())) return null
		return (
			this.sql<{ started_at: string }>`
				select started_at from meeting where brief_at = ${briefAt}`[0]
				?.started_at ?? null
		)
	}

	// ---- The handbook (worker/crew/handbook.ts) -----------------------------

	handbook(): HandbookType {
		return handbook(this.sql.bind(this))
	}

	addHandbookDocument(input: Required<HandbookDocumentInputType>) {
		const added = addHandbookDocument(this.sql.bind(this), input, now())
		if (added.ok) this.handbookChanged(added.id)
		return added
	}

	editHandbookDocument(id: number, edit: HandbookEditType) {
		const edited = this.ctx.storage.transactionSync(() =>
			editHandbookDocument(this.sql.bind(this), id, edit, now())
		)
		if (!edited.ok) return edited
		for (const note of edited.notes) this.noteOnce(note)
		this.handbookChanged(id)
		return { ok: true as const }
	}

	orderHandbook(ids: ReadonlyArray<number>) {
		this.ctx.storage.transactionSync(() =>
			orderHandbook(this.sql.bind(this), ids, now())
		)
		this.push({ type: 'handbook' })
	}

	settleSuggestion(id: number, state: 'applied' | 'declined') {
		const settled = settleSuggestion(this.sql.bind(this), id, state, now())
		if (settled) this.push({ type: 'handbook' })
		return settled
	}

	// An agent's suggested change to a handbook document, as a card where
	// its run is. Keeping it records it for the admin to apply by hand.
	suggestHandbookChange(input: {
		// The conversation that brings it, which hears the answer.
		run: RunKey
		agent: CrewKey
		document: string | number
		passage: string
		why: string
	}): { ok: true; messageId: string } | { ok: false; error: string } {
		const post = this.cardPoster(input.agent, input.run)
		if (typeof post !== 'function') return post
		const sql = this.sql.bind(this)
		const doc = findHandbookDocument(sql, input.document)
		if (!doc) {
			return {
				ok: false,
				error: `The handbook has no document "${input.document}" in force. Your <crew-context> lists the ones it has under "Handbook".`,
			}
		}
		const messageId = this.ctx.storage.transactionSync(() => {
			const id = addSuggestion(sql, { ...input, document: doc.id }, now())
			const messageId = post({
				kind: 'handbook',
				title: `A change to ${doc.name}`,
				body: suggestionBody(doc, input.passage, input.why),
				actions: CHARTER_ACTIONS,
				ref: id,
			})
			linkSuggestion(sql, id, messageId)
			return messageId
		})
		this.push({ type: 'handbook' })
		return { ok: true, messageId }
	}

	// The document list carries a handbook document's name.
	private handbookChanged(id: number) {
		this.push({ type: 'document', id })
		this.push({ type: 'handbook' })
	}

	// ---- Rituals and parked items -------------------------------------------

	rituals(): Array<RitualType> {
		return rituals(this.sql.bind(this))
	}

	// The admin's change to a ritual. The agent that runs it hears about it.
	setRitual(
		key: string,
		input: RitualInputType
	):
		| { ok: true; ritual: RitualType }
		| { ok: false; status: 400 | 404; error: string } {
		const sql = this.sql.bind(this)
		const before = ritual(sql, key)
		if (!before) return { ok: false, status: 404, error: 'No such ritual' }
		const projects = this.projects()
		if (
			input.project != null &&
			!projects.some((one) => one.key === input.project)
		) {
			return { ok: false, status: 400, error: 'No such project' }
		}
		const after = setRitual(sql, key, input, now())
		if (!after) return { ok: false, status: 404, error: 'No such ritual' }
		const note = ritualChangeNote(
			before,
			after,
			(project) => projects.find((one) => one.key === project)?.name ?? project
		)
		if (note) this.adminChanged(note.agent, note.what)
		this.push({ type: 'rituals' })
		return { ok: true, ritual: after }
	}

	restoreRitualPrompt(key: string) {
		const original = ritual(this.sql.bind(this), key)?.original
		return original
			? this.setRitual(key, { prompt: original })
			: {
					ok: false as const,
					status: 404 as const,
					error: 'No such ritual in code',
				}
	}

	// What a closed pull request left unchecked waits for the admin in the
	// thread under its line, whatever the rituals. Each ritual on for its
	// project is then told about the new items there, as a wake that counts
	// against AGENT_WAKES_PER_HOUR; past the limit, the agent hears at its next
	// run instead. A pull request with nothing new opens no thread and wakes
	// nobody. The caller delivers what this returns.
	parkPullRequest(pr: ClosedPullRequest, boxes: Array<FoundBox>) {
		const sql = this.sql.bind(this)
		if (!this.listsRepo(pr)) return []
		pruneParked(sql)
		const due = ritualsFor(sql, 'pull_request.closed', pr.project).filter(
			(one) => crew[one.agent].active
		)
		const items = keepBoxes(sql, pr, boxes, due[0]?.agent ?? null, now())
		if (!items.length) return []
		const thread = this.followUpThread(
			pr,
			due.map((one) => one.agent)
		)
		if (thread) {
			putInThread(sql, items, thread.root)
			this.pushThread(thread, null)
		} else {
			this.push({ type: 'parked' })
		}
		const ref = `${githubPrefix(this.projects(), pr)}#${pr.number}`
		return due.flatMap((one) => {
			if (this.takeAgentWake()) {
				return [
					{
						agent: one.agent,
						body: pullRequestRitualText({
							...one,
							pr,
							ref,
							items,
							inThread: !!thread,
						}),
						attributes: { ritual: one.key, project: pr.project },
						run: thread ? threadRun(thread.root) : MAIN_RUN,
					},
				]
			}
			this.adminChanged(
				one.agent,
				`left you the ritual "${one.name}" for ${ref}, which closed while the wake limit was reached: triage its ${items.length} new items, ${thread ? `waiting in [its thread](${threadHref(thread.root)}), which parked_items lists as undecided` : 'which parked_items lists'}`
			)
			return []
		})
	}

	// The thread a closed pull request's new items go in, with `agents` in it:
	// its open one, or a new one under its latest line in its project's room,
	// since each close posts a line. Null when there is no such line, or its
	// thread is closed: the items then stay on the parked list, and the ritual
	// runs in the agent's own room.
	private followUpThread(
		pr: ClosedPullRequest,
		agents: ReadonlyArray<CrewKey>
	) {
		const sql = this.sql.bind(this)
		const place = projectPlace(pr.project)
		const lines = sql<{ id: string }>`
			select id from message
			where place = ${place} and author = ${GITHUB_AUTHOR}
				and json_extract(github, '$.kind') = 'pr'
				and json_extract(github, '$.number') = ${pr.number}
				and json_extract(github, '$.action') in ('merged', 'closed')
				and lower(json_extract(github, '$.repo')) = ${pr.repo.toLowerCase()}
			order by at desc, id desc`
		const threads = lines.map((line) => threadRow(sql, line.id))
		const open = threads.find((row) => row && !row.closed_at)
		if (!open && (!lines.length || threads[0])) return null
		const root = open?.root ?? lines[0].id
		if (!open) {
			insertThread(sql, {
				root,
				place,
				agent: null,
				kind: 'message',
				project: pr.project,
				source: null,
				started_by: agents[0] ?? GITHUB_AUTHOR,
				at: now(),
			})
		}
		const row = threadRow(sql, root)!
		for (const agent of agents) this.joinThread(row, agent)
		return row
	}

	undecided() {
		return allUndecided(this.sql.bind(this))
	}

	parked(): Array<ParkedItemType> {
		return parkedItems(this.sql.bind(this))
	}

	// The admin's batch: each agent a ritual told about an item hears once.
	setParkedState(input: ParkedStateInputType) {
		const issue = input.state === 'filed' ? (input.issue ?? null) : null
		const changed = setParkedState(
			this.sql.bind(this),
			input.ids,
			input.state,
			issue,
			now()
		)
		for (const note of parkedChangeNotes(
			changed,
			stateChange(input.state, issue)
		)) {
			this.adminChanged(note.agent, note.what)
		}
		this.listChanged(changed)
		return { changed: changed.length }
	}

	// Tells the app of items that changed on the parked list, and of the
	// threads they were left in, which show them too.
	private listChanged(items: ReadonlyArray<{ id: number }>) {
		if (!items.length) return
		const sql = this.sql.bind(this)
		this.push({ type: 'parked' })
		for (const root of new Set(items.map(({ id }) => threadOfItem(sql, id)))) {
			const row = root ? threadRow(sql, root) : null
			// The app would list an older one, without its replies.
			if (row && (!row.closed_at || row.closed_at >= closedSince())) {
				this.pushThread(row, null)
			}
		}
	}

	editParked(id: number, text: string) {
		const sql = this.sql.bind(this)
		if (!parkedByIds(sql, [id]).length) return false
		const edited = editParkedText(sql, id, text, now())
		if (edited) {
			for (const note of parkedChangeNotes(
				[edited],
				(what) => `reworded ${what}`
			)) {
				this.adminChanged(note.agent, note.what)
			}
			this.listChanged([edited])
		}
		return true
	}

	// An agent's own changes go in its run's receipt, not to the admin.
	markParked(agent: CrewKey, input: ParkedStateInputType, run: RunKey) {
		const sql = this.sql.bind(this)
		const known = new Set(parkedByIds(sql, input.ids).map((item) => item.id))
		const issue = input.state === 'filed' ? (input.issue ?? null) : null
		const changed = setParkedState(sql, input.ids, input.state, issue, now())
		if (changed.length) {
			this.workspaceEdited(
				agent,
				stateChange(
					input.state,
					issue
				)(
					`${changed.length === 1 ? 'parked item' : 'parked items'} ${changed.map((item) => itemRef(item.id)).join(', ')}`
				),
				run
			)
			this.listChanged(changed)
		}
		return {
			changed: changed.map((item) => item.id),
			unknown: input.ids.filter((id) => !known.has(id)),
		}
	}

	// ---- GitHub's log -------------------------------------------------------

	// One verified webhook delivery. Its line in the project's room has no
	// routing, so it wakes nobody. False for a delivery, or a change, the room has seen.
	githubDelivery(
		delivery: string,
		result: Extract<WebhookResult, { kind: 'item' | 'remove' | 'deploy' }>
	) {
		const sql = this.sql.bind(this)
		if (!takeDelivery(sql, delivery)) return false
		if (!takeDelivery(sql, result.sameAs)) return false
		// The route matched the repository in an earlier call; the admin may
		// have taken it off its project since.
		const from =
			result.kind === 'remove'
				? result.at
				: result.kind === 'deploy'
					? result.deploy
					: result.item
		if (!this.listsRepo(from)) return true
		if (result.kind === 'remove') {
			removeGithubItem(sql, result.at, result.number)
		} else if (result.kind === 'deploy') {
			writeGithubDeploy(sql, result.deploy)
		} else {
			writeGithubItem(sql, result.item)
			if (result.event) {
				this.insert({
					author: GITHUB_AUTHOR,
					authorName: 'GitHub',
					body: githubEventLine(result.event),
					routing: null,
					card: null,
					place: projectPlace(result.item.project),
					github: result.event,
				})
			}
		}
		this.push({ type: 'github' })
		return true
	}

	// The hourly cron prunes the room's copy of GitHub. GitHub's webhook only
	// reports changes, so each repository's copy also starts with one
	// backfill from GitHub's API: the open items and those closed in the last
	// GITHUB_CLOSED_DAYS. After a repository's first backfill that succeeds,
	// this reads nothing more of it from GitHub. It also asks the Workers
	// about builds that are not live yet. The repositories it filled.
	async tendGithubLog() {
		const sql = this.sql.bind(this)
		pruneGithubLog(sql)
		await this.checkLiveDeploys()
		const waiting = projectRepos(sql).filter((at) => !at.checkedAt)
		const filled = await Promise.all(
			waiting.map(async ({ project, repo }) => {
				const at = { project, repo }
				const started = now()
				const since = daysBefore(Date.now(), GITHUB_CLOSED_DAYS)
				try {
					const github = githubFor(this.env, repo)
					if (!github) return null
					const pages = await Promise.all([
						github.issuePages({ state: 'open', pages: GITHUB_OPEN_PAGES }),
						github.issuePages({
							state: 'all',
							since,
							pages: GITHUB_RECENT_PAGES,
						}),
					])
					// The repository may have left its project while GitHub answered.
					if (!this.listsRepo(at)) return null
					for (const data of pages.flatMap((page) => page.items)) {
						const item = githubItemOf(data, at)
						if (item) writeGithubItem(sql, item)
					}
					markRepoChecked(sql, at, started)
					return repo
				} catch (error) {
					console.error(`Could not fill the GitHub list of ${repo}`, error)
					return null
				}
			})
		)
		const repos = filled.filter((repo) => repo !== null)
		if (repos.length) this.push({ type: 'github' })
		return repos
	}

	private listsRepo(at: GithubRepoType) {
		return (
			this.sql`
				select 1 from project_repo
				where project = ${at.project} and repo = ${at.repo}`.length > 0
		)
	}

	// Asks each Worker with a build that is not live yet which commit it
	// runs: one request per Worker, and none while every build is live.
	// True when no build is left waiting.
	async checkLiveDeploys() {
		const sql = this.sql.bind(this)
		const projects = this.projects()
		const answers = await Promise.all(
			workersAwaitingLive(sql).map(async (waiting) =>
				Object.assign(waiting, {
					commit: await liveCommit(
						this.env,
						waiting.worker,
						projects.find((project) => project.key === waiting.project) ?? null
					),
				})
			)
		)
		let changed = false
		for (const { worker, commit, ...from } of answers) {
			if (commit && markGithubDeployLive(sql, from, worker, commit)) {
				changed = true
			}
		}
		if (changed) {
			this.push({ type: 'github' })
			this.offerLiveChecks()
		}
		return workersAwaitingLive(sql).length === 0
	}

	// ---- Browser checks of merged pull requests (worker/verify/) ----------

	verifications() {
		return verifications(this.sql.bind(this))
	}

	private mergedLines(since: string) {
		return toMergedLines(
			mergedLines(this.sql.bind(this), since),
			this.projects()
		)
	}

	// Offers each merged pull request whose commit just went live to
	// VERIFY_AGENT. Nobody wakes: the offer rides along with its next run.
	private offerLiveChecks() {
		const sql = this.sql.bind(this)
		const offered = offerLive(sql, {
			lines: this.mergedLines(daysBefore(Date.now(), OFFER_WINDOW_DAYS)),
			deploys: githubDeploys(sql),
			origins: checkOrigins(this.projects(), import.meta.env.DEV),
		})
		if (offered.length) this.push({ type: 'verification' })
	}

	private checksBriefing() {
		return verifyBriefingText({
			...takeBriefing(this.sql.bind(this)),
			projects: this.projects(),
		})
	}

	// The admin's "Verify this" on a merged pull request's line. `wake` is
	// false for a check that was already waiting, and when the hourly limit
	// on wakes is spent: the request then rides along with the agent's next
	// run.
	requestVerification(input: VerifyRequestType & { by: string }) {
		const line = this.mergedLines(
			daysBefore(Date.now(), GITHUB_DEPLOY_DAYS)
		).findLast(
			(item) =>
				item.project === input.project &&
				sameRepo(item.repo, input.repo) &&
				item.event.number === input.number
		)
		if (!line) {
			return {
				ok: false as const,
				status: 404 as const,
				error: 'No merged pull request with that number in the room',
			}
		}
		const builds = githubDeploys(this.sql.bind(this)).filter(
			(deploy) =>
				deploy.project === line.project &&
				sameRepo(deploy.repo, line.repo) &&
				deploy.sha === line.event.sha
		)
		if (mergeTicksOf(builds) !== 'live') {
			return {
				ok: false as const,
				status: 409 as const,
				error:
					'This merge is not live yet: the browser would check the build before it',
			}
		}
		if (!checkOrigins(this.projects(), import.meta.env.DEV).has(line.project)) {
			return {
				ok: false as const,
				status: 400 as const,
				error:
					'The project has no https URL on the Projects page, so there is nowhere to check it',
			}
		}
		const { id, created } = requestCheck(this.sql.bind(this), line, input.by)
		this.push({ type: 'verification' })
		return {
			ok: true as const,
			verification: verificationById(this.sql.bind(this), id),
			wake: created && this.takeAgentWake(),
		}
	}

	// VERIFY_AGENT's plan for an offer. The room checks it against the
	// project's URL before keeping it, then runs it in the background.
	async planVerification(agent: CrewKey, id: number, plan: VerifyPlanType) {
		const sql = this.sql.bind(this)
		const check = verificationById(sql, id)
		if (!check) return { ok: false as const, error: `No verification ${id}.` }
		const origin = checkOrigins(this.projects(), import.meta.env.DEV).get(
			check.project
		)
		if (!origin) {
			return {
				ok: false as const,
				error: `${check.project} has no https URL to check; skip this one.`,
			}
		}
		const checked = checkPlan(plan, origin)
		if (!checked.ok) return checked
		const proposed = proposePlan(sql, { id, agent, plan: checked.plan })
		if (!proposed.ok) return proposed
		this.push({ type: 'verification' })
		await this.schedule(0, 'runVerification', id)
		return { ok: true as const, origin }
	}

	skipVerification(agent: CrewKey, id: number, reason: string) {
		const skipped = skipCheck(this.sql.bind(this), { id, agent, reason })
		if (skipped.ok) this.push({ type: 'verification' })
		return skipped
	}

	// The scheduled run of a proposed check. The browser takes one check at
	// a time, so a check that finds another running waits a minute.
	async runVerification(id: number) {
		const sql = this.sql.bind(this)
		const started = startCheck(sql, id)
		if (started === 'busy') {
			await this.schedule(60, 'runVerification', id)
			return
		}
		if (!started) return
		this.push({ type: 'verification' })
		const origin = checkOrigins(this.projects(), import.meta.env.DEV).get(
			started.project
		)
		const results = await runCheck({
			plan: started.plan,
			origin: origin ?? '',
			executor: origin
				? browserExecutor(this.env.BROWSER)
				: {
						run: () => {
							throw new Error("the project's URL is gone")
						},
					},
			save: (shot) => {
				const info = imageInfo(shot.image)
				return info
					? this.saveImage({
							kind: 'verification',
							author: VERIFY_AUTHOR,
							mimeType: shot.mimeType,
							width: info.width,
							height: info.height,
							bytes: shot.image,
						})
					: null
			},
		})
		const state = finishCheck(sql, id, results)
		const check = verificationById(sql, id)
		if (state === 'failed' && check) {
			const report = failureCard(check, this.projects())
			const message = this.insert({
				author: VERIFY_AUTHOR,
				authorName: 'Browser check',
				body: report.body,
				routing: null,
				card: report.card,
				place: projectPlace(check.project),
			})
			setReport(sql, id, message.id)
		}
		this.push({ type: 'verification' })
	}

	// The hourly cron's upkeep of the checks.
	tendVerifications() {
		if (tendChecks(this.sql.bind(this))) this.push({ type: 'verification' })
	}

	githubLog(): GithubLogType {
		return {
			items: githubItems(this.sql.bind(this)),
			deploys: githubDeploys(this.sql.bind(this)),
			deploysSince: daysBefore(Date.now(), GITHUB_DEPLOY_DAYS),
			repos: projectRepos(this.sql.bind(this)),
		}
	}

	// ---- Internals ----------------------------------------------------------

	private applyTodoChange(
		id: number,
		change: { done?: boolean; note?: string | null }
	) {
		if (change.done !== undefined) {
			this.sql`
				update todo set done = ${Number(change.done)}, done_at = ${change.done ? now() : null}
				where id = ${id}`
		}
		if (change.note !== undefined) {
			this.sql`update todo set note = ${change.note} where id = ${id}`
		}
	}

	private saveOpenItem(agent: CrewKey, title: string, tag: string | null) {
		return this.sql<{ id: number }>`
			insert into open_item (agent, title, tag, at)
			values (${agent}, ${title}, ${tag}, ${now()})
			returning id`[0].id
	}

	private saveTodo(
		agent: CrewKey,
		text: string,
		note: string | null,
		thread: string | null = null
	) {
		const { id } = this.sql<{ id: number }>`
			insert into todo (agent, text, note, at, thread)
			values (${agent}, ${text}, ${note}, ${now()}, ${thread})
			returning id`[0]
		return id
	}

	private saveMemory(
		agent: CrewKey,
		text: string,
		playbook: Playbook | null = null
	) {
		const { id } = this.sql<{ id: number }>`
			insert into memory (agent, text, at, kind, domain)
			values (${agent}, ${text}, ${now()}, ${playbook?.kind ?? 'fact'}, ${playbook?.domain ?? null})
			returning id`[0]
		return id
	}

	private insert(input: {
		id?: string
		author: string
		authorName: string
		body: string
		images?: Array<MessageImageType>
		routing: RoutingType | null
		card: CrewMessageType['card']
		place: MessagePlaceType
		receipt?: boolean
		parent?: string | null
		github?: GithubEventType
		wokenBy?: string | null
		// The conversation that posted it, for an agent's post.
		run?: RunKey | null
	}): CrewMessageType {
		const row: MessageRow = {
			id: input.id ?? newMessageId(),
			at: now(),
			author: input.author,
			author_name: input.authorName,
			body: input.body,
			routing: input.routing ? JSON.stringify(input.routing) : null,
			card: input.card ? JSON.stringify(input.card) : null,
			answer: null,
			place: input.place,
			parent: input.parent ?? null,
			corrected: null,
			receipt: input.receipt ? 1 : 0,
			thread_run_at: null,
			images: input.images?.length ? JSON.stringify(input.images) : null,
			github: input.github ? JSON.stringify(input.github) : null,
			woken_by: input.wokenBy ?? null,
			pick: null,
		}
		this.sql`
			insert into message (id, at, author, author_name, body, routing, card, answer, place, parent, receipt, images, github, woken_by, run)
			values (${row.id}, ${row.at}, ${row.author}, ${row.author_name}, ${row.body}, ${row.routing}, ${row.card}, ${row.answer}, ${row.place}, ${row.parent}, ${row.receipt}, ${row.images}, ${row.github}, ${row.woken_by}, ${input.run ?? null})`
		const message = toMessage(row)
		this.pushMessage(message)
		return message
	}

	private pushMessage(message: CrewMessageType) {
		this.push({ type: 'message', message })
	}

	// The admin's "..." messages in this timeline since their last message
	// there that was not one.
	private stackedBodies(author: string, place: MessagePlaceType) {
		const rows = this.sql<{
			body: string
			images: string | null
			routing: string | null
		}>`
			select body, images, routing from message
			where author = ${author} and place = ${place}
			order by at desc, id desc
			limit 20`
		const stacked: Array<string> = []
		for (const row of rows) {
			const routing = row.routing
				? (JSON.parse(row.routing) as RoutingType)
				: null
			if (routing?.kind !== 'stack') break
			const images = row.images
				? (JSON.parse(row.images) as Array<MessageImageType>)
				: []
			stacked.unshift(withImageLines(row.body, images))
		}
		return stacked
	}

	// A timeline's latest messages. `speakers` keeps only the admin's and the
	// crew's, leaving out lines such as GitHub's.
	private latestRows(place: MessagePlaceType, limit: number, speakers = false) {
		return speakers
			? this.sql<MessageRow>`select * from (
					select * from message
					where place = ${place}
						and (author like 'admin:%' or author in (select value from json_each(${CREW_KEYS})))
					order by at desc, id desc limit ${limit}
				) order by at, id`
			: this.sql<MessageRow>`select * from (
					select * from message where place = ${place}
					order by at desc, id desc limit ${limit}
				) order by at, id`
	}

	// The messages the admin and the crew wrote in one timeline since the
	// agent last finished a run there. The cursor moves when the run
	// finishes. Lines such as GitHub's are left out: a burst of them would
	// push the conversation out of the 60, and the agents that need them read
	// the GitHub section of their briefing.
	private unread(agent: CrewKey, place: MessagePlaceType): UnreadTimeline {
		const cursor = this.sql<{
			at: string | null
		}>`select at from cursor where agent = ${agent} and place = ${place}`[0]?.at
		const rows = cursor
			? this.sql<MessageRow>`select * from (
							select * from message
							where place = ${place} and at > ${cursor}
								and (author like 'admin:%' or author in (select value from json_each(${CREW_KEYS})))
							order by at desc limit 60
						) order by at, id`
			: this.latestRows(place, 30, true)
		const last = rows.at(-1)?.at
		if (!last) return { since: !!cursor, messages: [] }
		this.sql`
			insert into cursor (agent, place, pending_at) values (${agent}, ${place}, ${last})
			on conflict (agent, place) do update set pending_at = excluded.pending_at`
		const favours = Object.fromEntries(
			this.sql<{ root: string } & FavourNoteType>`
				select root, helper, state from favour
				where root in (select value from json_each(${JSON.stringify(rows.map((row) => row.id))}))`.map(
				({ root, ...note }) => [root, note]
			)
		)
		return { since: !!cursor, messages: rows.map(toMessage), favours }
	}

	private seenAt(uid: string, place: MessagePlaceType) {
		return (
			this.sql<{ at: string }>`
				select at from seen where uid = ${uid} and place = ${place}`[0]?.at ??
			null
		)
	}

	private setWeekly(change: Partial<WeeklyType>) {
		this.setState({
			...this.state,
			weekly: { ...this.state.weekly, ...change },
		})
	}

	private setStatus(agent: CrewKey, status: AgentStatusType) {
		this.setState({
			...this.state,
			statuses: { ...this.state.statuses, [agent]: status },
		})
	}

	// Labels the CLEF decision behind each message this run received with
	// whether the run posted anything. "silent" is a weak sign that the
	// message did not need the agent.
	private recordOutcomes(agent: CrewKey, since: string, run: RunKey) {
		const posted =
			this.sql`
				select 1 from message
				where author = ${agent} and receipt = 0 and at >= ${since}
					and (run = ${run} or (run is null and ${run} = ${MAIN_RUN}))
				limit 1`.length > 0
		const decisions = this.sql<{
			message_id: string
			outcomes: string
		}>`select message_id, outcomes from run_message
				join clef_decision using (message_id)
				where agent = ${agent} and conversation = ${run}`
		this.sql`
			delete from run_message
			where agent = ${agent} and conversation = ${run}`
		for (const decision of decisions) {
			this.noteOutcome(
				decision.message_id,
				agent,
				posted ? 'posted' : 'silent',
				decision.outcomes
			)
		}
	}

	private noteOutcome(
		messageId: string,
		agent: CrewKey,
		outcome: ClefOutcome,
		saved = this.sql<{ outcomes: string }>`
			select outcomes from clef_decision where message_id = ${messageId}`[0]
			?.outcomes
	) {
		if (saved === undefined) return
		const outcomes = withOutcome(
			JSON.parse(saved) as Record<string, string>,
			agent,
			outcome
		)
		this.sql`
			update clef_decision set outcomes = ${JSON.stringify(outcomes)}
			where message_id = ${messageId}`
	}

	private takeAgentWake() {
		const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
		this.sql`delete from agent_wake where at < ${hourAgo}`
		const { count } = this.sql<CountRow>`
			select count(*) as count from agent_wake`[0]
		const budget =
			this.env.CREW_FAUX_MODEL === 'on'
				? FAUX_WAKES_PER_HOUR
				: AGENT_WAKES_PER_HOUR
		if (count >= budget) return false
		this.sql`insert into agent_wake (at) values (${now()})`
		return true
	}

	// What the agent has written for GitHub in the run `run`: cards it
	// drafted, and direct edits. The tools' loop guards read this, since a
	// tool's own state does not outlive one model call.
	githubWritesThisRun(agent: CrewKey, run: RunKey) {
		const since = this.runStart(agent, run) ?? now()
		const drafts = githubDraftsInRun(this.sql.bind(this), agent, run, since)
		const { edits } = this.sql<{ edits: number }>`
			select count(*) as edits from edit_log
			where agent = ${agent} and run = ${run} and at >= ${since}
				and what like 'edited %'`[0]
		return { drafts, edits }
	}

	triageContext() {
		return triageBriefingText({
			now: now(),
			commonKnowledge: this.commonKnowledge(),
		})
	}

	feedbackSources() {
		return feedbackSources(this.sql.bind(this))
	}

	saveFeedbackSource(source: { project: string; url: string; secret: string }) {
		saveFeedbackSource(this.sql.bind(this), source, now())
	}

	removeFeedbackSource(project: string) {
		return removeFeedbackSource(this.sql.bind(this), project)
	}

	settleFeedback(
		source: { project: string; url: string },
		cursor: string | null
	) {
		settleFeedback(this.sql.bind(this), source, cursor)
	}

	feedbackTriage(project: string): Array<FeedbackTriageType> {
		return feedbackTriage(this.sql.bind(this), project)
	}

	offerFeedback(project: string, ids: Array<string>) {
		offerFeedback(this.sql.bind(this), project, ids, now())
	}

	feedbackOfferedSince(project: string, since: string) {
		return offeredSince(this.sql.bind(this), project, since)
	}

	// No receipt and no workspaceEdited: both reach a room, and every briefing
	// reads the rooms. A triage is read only on the admin's Feedback page.
	triageFeedback(
		agent: CrewKey,
		input: {
			project: string
			feedbackId: string
			outcome: FeedbackOutcome
			room: RoomKey
			issue: number | null
			repo: string | null
			note: string | null
		}
	): { ok: true } | { ok: false; error: string } {
		const project = this.projects().find((row) => row.key === input.project)
		const at = issueRepo(project?.repos ?? [], input.issue, input.repo)
		if (!at.ok) return at
		const recorded = triageFeedback(
			this.sql.bind(this),
			{ ...input, repo: at.repo, agent },
			now()
		)
		return recorded
			? { ok: true }
			: {
					ok: false,
					error: `No feedback item ${input.feedbackId} was given to you. Use an id from the <feedback-triage> message.`,
				}
	}

	// An agent's own edit, in the workspace or on GitHub: it goes in the
	// receipt that ends the run `run`.
	workspaceEdited(agent: CrewKey, what: string, run: RunKey) {
		this.sql`
			insert into edit_log (agent, what, at, run)
			values (${agent}, ${what}, ${now()}, ${run})`
		this.push({ type: 'workspace', agent })
	}

	private editsOfRun(agent: CrewKey, run: { run: RunKey; since: string }) {
		return this.sql<{ what: string }>`
			select what from edit_log
			where agent = ${agent} and run = ${run.run} and at >= ${run.since}
			order by rowid`.map((edit) => edit.what)
	}

	// A run that changed the agent's workspace ends with a receipt where it
	// ran, built from the edits it made rather than from its own account.
	private postReceipt(
		agent: CrewKey,
		run: { run: RunKey; since: string },
		at: RunPlace & { wokenBy: string | null }
	) {
		const edits = this.editsOfRun(agent, run)
		if (!edits.length) return
		this.insert({
			author: agent,
			authorName: displayName(agent),
			body: `👍 ${edits.length === 1 ? 'one edit' : `${edits.length} edits`}: ${edits.join('; ')}`,
			routing: null,
			card: null,
			place: at.place,
			receipt: true,
			parent: at.parent,
			wokenBy: at.wokenBy,
		})
	}

	private messageById(id: string): CrewMessageType | null {
		const row = this.sql<MessageRow>`select * from message where id = ${id}`[0]
		return row ? toMessage(row) : null
	}

	private tableColumns(table: string) {
		return new Set(
			this.sql<{ name: string }>`
				select name from pragma_table_info(${table})`.map((c) => c.name)
		)
	}

	// Cards that wait on the admin's answer, in a room with its threads or
	// in one thread (worker/crew/cards.ts).
	private openCards(place: MessagePlaceType) {
		return cardsWaiting<MessageRow>(this.sql.bind(this), place).map(toMessage)
	}

	private answeredCards(place: MessagePlaceType) {
		return cardsAnswered<MessageRow>(this.sql.bind(this), place).map(toMessage)
	}

	private countOpenCards() {
		return openCardCounts(this.sql.bind(this), [
			READY_ROOM,
			...this.projects().map((project) => projectPlace(project.key)),
		])
	}

	private openCardsChanged() {
		this.setState({ ...this.state, openCards: this.countOpenCards() })
	}

	private push(event: RoomEvent) {
		this.broadcast(JSON.stringify(event))
	}
}

// A card an agent brings the admin.
type CardInput = {
	author: CrewKey
	kind: CardType['kind']
	title: string
	body: string
	actions: Array<ActionType>
	ref?: number
	draft?: GithubDraftType
	repo?: GithubRepoType
	usernameWords?: Array<UsernameWordType>
	covers?: Array<number>
	sketches?: Array<SketchType>
	layout?: CardType['layout']
	from?: SketchOriginType
	paintings?: Array<PaintingType>
	svgs?: Array<SvgRefType>
	wrapUp?: WrapUpType
}

export type CardRefusal = { ok: false; error: string }

// One line, cut to `max` characters.
const clip = (text: string, max: number) => {
	const line = text.replace(/\s+/g, ' ').trim()
	return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

// What the admin did that answered a wrap-up without waking its proposer,
// which hears it in its next run in the thread. An agent's edit to the brief
// is in that run's receipt.
const wrapUpTold: Partial<Record<WrapUpAnswerType, string>> = {
	withdrawn: 'wrote in the thread, which withdrew your wrap-up',
	closed: 'closed the thread without your wrap-up, so nothing on it was kept',
}

const newMessageId = () =>
	`${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`

// A report to an agent about a card, for the conversation that posted it.
export type CardReport = { agent: CrewKey; body: string; run: RunKey }
// One user turn whose streamed reply the room follows.
type DmTurn = {
	agent: CrewKey
	messageId: string
	submission: string
	run: RunKey
}

const dmLiveKey = (turn: Pick<DmTurn, 'agent' | 'run'>) =>
	`${turn.agent}/${turn.run}`

const atRun = (
	run: RunKey,
	reports: Array<{ agent: CrewKey; body: string }>
): Array<CardReport> => reports.map((report) => ({ ...report, run }))

// The message a user turn delivers is not also news in the agent's own room.
function withoutMessage(timeline: UnreadTimeline, id: string | null) {
	return id
		? { ...timeline, messages: timeline.messages.filter((m) => m.id !== id) }
		: timeline
}

function sanitize(routing: RoutingType): RoutingType {
	if (routing.kind === 'route') return routeTo(routing.agents, routing.by)
	if (routing.kind === 'reply' && routing.agents[0]) {
		return replyTo(routing.agents[0], routing.by)
	}
	if (routing.kind === 'everyone') return everyoneTo(routing.agents, routing.by)
	return { ...routing, agents: [] }
}

// The admin's message is a user turn for each agent it wakes, whose reply
// streams. `agents` may be fewer than the routing's: a correction wakes only
// the agents not woken before.
function wakesFor(
	agents: Array<CrewKey>,
	wake: Pick<Wake, 'body' | 'messageId' | 'place'>
): Array<Wake> {
	return agents.map((agent) => ({ ...wake, agent, userTurn: true }))
}
