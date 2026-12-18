import { READY_ROOM } from '../shared/crew'
import { sharedRun, WEEKLY_BRIEF_SIGNAL } from '../worker/crew/runs'
import { deliver, roomFor } from './crew'

// Asks command-1 for this week's brief in the Ready Room's conversation,
// where the brief is posted, with the room's numbers for the week.
export async function requestBrief(attributes: Record<string, string>) {
	const facts = await (await roomFor()).briefFacts()
	await deliver(
		'command-1',
		WEEKLY_BRIEF_SIGNAL,
		`Write this week's brief with write_brief: one post in the Ready Room, with a short section for each active project. The weekly meeting with the admin is due once the brief is in the Ready Room.\n\n${facts}`,
		{ ...attributes, room: READY_ROOM },
		sharedRun(READY_ROOM)
	)
}
