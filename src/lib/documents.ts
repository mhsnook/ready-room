import { COACH } from '../../shared/weekly-plan'
import {
	READY_ROOM,
	SITREP,
	WEEKLY_PLAN,
	type DocumentRoomType,
	type DocumentSummaryType,
	type RoomKey,
} from '../../shared/crew'
import { dayLabel } from './format'

// Any shared room, which is not a room in `roomKeys`.
export const CREW = 'crew'
export type DetailsRoom = RoomKey | typeof CREW

// The details of the room a document belongs to. The handbook's documents
// belong to the Ready Room, whose details are a shared room's.
export const detailsOf = (room: DocumentRoomType): DetailsRoom =>
	room === READY_ROOM ? CREW : room

// The documents every agent reads in full on every run, which every room's
// details pin first: the Situation Report, then the weekly plan.
const pinOrder = (document: DocumentSummaryType) =>
	document.name === SITREP
		? 0
		: document.name === WEEKLY_PLAN && document.room === COACH
			? 1
			: 2

// A room's details panel opens the pinned documents and the room's own. A
// shared room's opens the handbook's documents too.
export const showsDocument = (
	room: DetailsRoom,
	document: DocumentSummaryType
) => pinOrder(document) < 2 || detailsOf(document.room) === room

// What one room's details panel lists under Documents, pinned ones first.
// The handbook has a section of its own.
export const roomDocuments = (
	room: DetailsRoom,
	documents: Array<DocumentSummaryType>
): Array<DocumentSummaryType> =>
	documents
		.filter((doc) => doc.room !== READY_ROOM && showsDocument(room, doc))
		.toSorted((a, b) => pinOrder(a) - pinOrder(b))

export const documentStatus = (document: DocumentSummaryType) =>
	document.at
		? `Revision ${document.revision} · ${document.byName}, ${dayLabel(document.at)}`
		: 'Not written yet'
