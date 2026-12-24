import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { routeTo, type CrewKey, type RoutingType } from '../../shared/crew'
import {
	clefExamples,
	logCorrection,
	logDecision,
	logPrediction,
} from './clef-log'
import type { Sql } from './paintings'

// The room's own DDL, read from room.ts so a test never runs against a copy
// that drifted.
function decisions() {
	const ddl = /create table if not exists clef_decision \([\s\S]*?\n\t\t\t\);/
	const db = new DatabaseSync(':memory:')
	db.exec(ddl.exec(readFileSync('worker/crew/room.ts', 'utf8'))![0])
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	let minute = 0
	const log = (
		messageId: string,
		routing: RoutingType,
		predicted: RoutingType | null
	) => {
		minute += 1
		const at = `2026-12-01T10:${String(minute).padStart(2, '0')}:00.000Z`
		logDecision(sql, { messageId, text: messageId, predicted, routing, at })
	}
	return { sql, log }
}

const to = (agent: CrewKey, by: RoutingType['by'] = 'you') =>
	routeTo([agent], by)
const inRoom: RoutingType = { kind: 'room', agents: [], by: 'you' }
const example = (text: string, agent: CrewKey) => ({
	text,
	routing: { kind: 'route', agents: [agent] },
})

describe("the admin's pick, logged before CLEF answers", () => {
	it('is an example while CLEF has not answered, and if it never does', () => {
		const { sql, log } = decisions()
		log('picked', to('product-1'), null)
		log('left', inRoom, null)
		expect(clefExamples(sql)).toEqual([
			example('picked', 'product-1'),
			{ text: 'left', routing: { kind: 'room', agents: [] } },
		])
	})

	it('stays an example when CLEF would have sent it elsewhere, and not when it agrees', () => {
		const { sql, log } = decisions()
		log('overruled', to('product-1'), null)
		log('agreed', to('product-1'), null)
		logPrediction(sql, 'overruled', to('product-2', 'model'))
		logPrediction(sql, 'agreed', to('product-1', 'model'))
		expect(clefExamples(sql)).toEqual([example('overruled', 'product-1')])
	})

	it('keeps a correction made before CLEF answers', () => {
		const { sql, log } = decisions()
		log('corrected', to('product-1'), null)
		logCorrection(sql, 'corrected', to('command-1'))
		logPrediction(sql, 'corrected', to('product-1', 'model'))
		expect(clefExamples(sql)).toEqual([example('corrected', 'command-1')])
	})
})

describe('a message CLEF or a rule routed', () => {
	it('is an example only once the admin corrects it', () => {
		const { sql, log } = decisions()
		log('sent', to('product-1', 'model'), to('product-1', 'model'))
		expect(clefExamples(sql)).toEqual([])
		logCorrection(sql, 'sent', to('product-2'))
		expect(clefExamples(sql)).toEqual([example('sent', 'product-2')])
	})

	it('is an example when the admin picked someone other than its @mention', () => {
		const { sql, log } = decisions()
		log('mention', to('product-1'), to('product-2', 'rule'))
		expect(clefExamples(sql)).toEqual([example('mention', 'product-1')])
	})
})
