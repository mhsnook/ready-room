import { describe, expect, it } from 'vitest'
import { sideBySide, sideBySideAnswers } from '../../shared/answers'
import type {
	AnswerPickType,
	CrewKey,
	CrewMessageType,
} from '../../shared/crew'
import {
	answering,
	pickNote,
	pickNotes,
	takenBackNote,
	type PickContext,
} from './answers'

const message = (
	id: string,
	author: string,
	over: Partial<CrewMessageType> = {}
): CrewMessageType => ({
	id,
	at: '2026-12-02T09:00:00Z',
	author,
	authorName: author,
	body: `${id}'s text`,
	images: [],
	routing: null,
	card: null,
	answer: null,
	place: 'ready',
	corrected: null,
	receipt: false,
	parent: null,
	thread: null,
	github: null,
	wokenBy: null,
	pick: null,
	...over,
})

const question = message('q', 'admin:u1', {
	body: 'Should we ship the review screen this week?',
})
const janeway = message('r', 'command-1', {
	wokenBy: 'q',
	body: 'Ship it. The charter says small steps.',
})
const data = message('d', 'command-2', {
	wokenBy: 'q',
	body: 'Not yet: 3 of 12 reviewers hit the bug.',
})

describe('sideBySideAnswers', () => {
	it('finds the answers when two agents answered', () => {
		expect(sideBySideAnswers(question, [janeway, data])).toEqual([
			janeway,
			data,
		])
	})

	it('finds none when only one agent answered, however often', () => {
		const again = message('r2', 'command-1', { wokenBy: 'q' })
		expect(sideBySideAnswers(question, [janeway, again])).toBeNull()
	})

	it('leaves out receipts and other messages', () => {
		const receipt = message('x', 'command-2', { wokenBy: 'q', receipt: true })
		const other = message('o', 'command-2', { wokenBy: 'elsewhere' })
		expect(sideBySideAnswers(question, [janeway, receipt, other])).toBeNull()
	})

	it('leaves out a card an agent brought with its answer', () => {
		const card = message('c', 'command-2', {
			wokenBy: 'q',
			card: { kind: 'decide', title: 'Ship?', actions: [], ref: null },
		})
		expect(sideBySideAnswers(question, [janeway, card])).toBeNull()
	})

	it('groups no answers under an agent message', () => {
		const fromAgent = message('q', 'product-1')
		expect(sideBySideAnswers(fromAgent, [janeway, data])).toBeNull()
	})
})

describe('sideBySide', () => {
	it('maps each grouped answer to its question and group', () => {
		const lone = message('q2', 'admin:u1')
		const loneAnswer = message('l', 'command-1', { wokenBy: 'q2' })
		const groups = sideBySide([question, janeway, data, lone, loneAnswer])
		expect([...groups.keys()]).toEqual(['r', 'd'])
		expect(groups.get('d')).toEqual({ question, answers: [janeway, data] })
	})

	it('needs the question in the timeline', () => {
		expect(sideBySide([janeway, data]).size).toBe(0)
	})
})

const context: PickContext = {
	question,
	answers: [janeway, data],
	room: 'the Ready Room',
}
const pick = (answer: string, why: string | null = null): AnswerPickType => ({
	answer,
	by: 'sam',
	at: '2026-12-02T10:00:00Z',
	why,
})

describe('pickNote', () => {
	it('tells the picked agent, and invites a charter entry', () => {
		expect(pickNote('command-2', pick('d', 'numbers first'), context)).toBe(
			'liked your answer to their message in the Ready Room ("Should we ship the review screen this week?"), of the answers the crew posted side by side. Why: "numbers first". A pick is feedback on the answer, not a verdict on you. If it shows a lasting preference of theirs, propose a charter entry with propose_charter'
		)
	})

	it('tells the others whose answer, and what it said', () => {
		expect(pickNote('command-1', pick('d'), context)).toBe(
			'liked Data\'s answer to their message in the Ready Room ("Should we ship the review screen this week?") over yours: "Not yet: 3 of 12 reviewers hit the bug.". A pick is feedback on the answer, not a verdict on you. If it shows a lasting preference of theirs, propose a charter entry with propose_charter'
		)
	})

	it('says nothing for an answer outside the group', () => {
		expect(pickNote('command-1', pick('gone'), context)).toBeNull()
	})
})

describe('takenBackNote', () => {
	it('names whose answer it was', () => {
		expect(takenBackNote('command-2', pick('d'), context)).toMatch(
			/^took back their pick of your answer/
		)
		expect(takenBackNote('command-1', pick('d'), context)).toMatch(
			/^took back their pick of Data's answer/
		)
	})
})

// Notes not read yet, as the room's admin_change rows.
const pending = (notes: Array<{ agent: CrewKey; note: string }>) => {
	const rows = [...notes]
	const unheard = (agent: CrewKey, note: string) => {
		const index = rows.findIndex((r) => r.agent === agent && r.note === note)
		if (index < 0) return false
		rows.splice(index, 1)
		return true
	}
	return { rows, unheard }
}

describe('pickNotes', () => {
	it('tells every agent that answered of a first pick', () => {
		const notes = pickNotes(
			{ ...context, previous: null, next: pick('r') },
			() => false
		)
		expect(notes.map((n) => n.agent)).toEqual(['command-1', 'command-2'])
		expect(notes[0].note).toMatch(/^liked your answer/)
		expect(notes[1].note).toMatch(/^liked Capt Janeway's answer/)
	})

	it('replaces a pick the agents have not heard yet', () => {
		const first = pickNotes(
			{ ...context, previous: null, next: pick('r') },
			() => false
		)
		const queue = pending(first)
		const changed = pickNotes(
			{ ...context, previous: pick('r'), next: pick('d') },
			queue.unheard
		)
		expect(queue.rows).toEqual([])
		expect(changed.map((n) => n.note)).toEqual([
			pickNote('command-1', pick('d'), context),
			pickNote('command-2', pick('d'), context),
		])
	})

	it('drops an unheard pick that is taken back, and says nothing', () => {
		const queue = pending(
			pickNotes({ ...context, previous: null, next: pick('r') }, () => false)
		)
		const notes = pickNotes(
			{ ...context, previous: pick('r'), next: null },
			queue.unheard
		)
		expect(queue.rows).toEqual([])
		expect(notes).toEqual([])
	})

	it('tells agents that heard a pick that it was taken back', () => {
		const notes = pickNotes(
			{ ...context, previous: pick('r'), next: null },
			() => false
		)
		expect(notes.map((n) => n.note)).toEqual([
			takenBackNote('command-1', pick('r'), context),
			takenBackNote('command-2', pick('r'), context),
		])
	})
})

describe('answering', () => {
	it('answers the earliest message not answered yet', () => {
		const asked = [
			{ id: 'a', answered: 0 },
			{ id: 'b', answered: 0 },
		]
		expect(answering(asked)).toBe('a')
		expect(answering([{ id: 'a', answered: 1 }, asked[1]])).toBe('b')
	})

	it('falls back to the latest when all are answered, and to none', () => {
		const asked = [
			{ id: 'a', answered: 1 },
			{ id: 'b', answered: 1 },
		]
		expect(answering(asked)).toBe('b')
		expect(answering([])).toBeNull()
	})
})
