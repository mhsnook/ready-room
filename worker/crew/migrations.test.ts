import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// A migration's position in CrewRoom's list is the schema version it brings
// the room to, and production has run every one already on main. These pin
// the shipped tail of the list, so a merge cannot slip a new one in before
// one production has run.
const migrations = () => {
	const source = readFileSync('worker/crew/room.ts', 'utf8')
	const list = /const migrations = \[([\s\S]*?)\n\t\t\]/.exec(source)?.[1] ?? ''
	return [...list.matchAll(/this\.(\w+)\(\)/g)].map((match) => match[1])
}

describe("CrewRoom's migrations", () => {
	it('keeps the shipped order, and runs the GitHub log by project 16th', () => {
		const list = migrations()
		expect(list.indexOf('addAnswerLinks')).toBe(14)
		expect(list.indexOf('keyGithubLogByProject')).toBe(15)
	})

	it('scopes feedback by project 17th', () => {
		expect(migrations().indexOf('scopeFeedbackByProject')).toBe(16)
	})

	it("connects the seeded project's database reader 18th", () => {
		expect(migrations().indexOf('connectSeededProject')).toBe(17)
	})

	it('keys runs by conversation 19th', () => {
		expect(migrations().indexOf('keyRunsByConversation')).toBe(18)
	})

	it('records the conversation of each post and note 20th', () => {
		expect(migrations().indexOf('addConversationKeys')).toBe(19)
	})

	it('records the conversation of each streamed turn 21st', () => {
		expect(migrations().indexOf('addTurnConversations')).toBe(20)
	})

	it('folds both kinds of thread into one table 22nd', () => {
		expect(migrations().indexOf('foldThreads')).toBe(21)
	})

	it("drops the admin's edited characters 25th", () => {
		expect(migrations().indexOf('dropEditedCharacters')).toBe(22)
		expect(migrations()).toHaveLength(23)
	})
})
