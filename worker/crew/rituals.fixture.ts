import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { columnsOf } from './github-log.fixture'
import type { Sql } from './paintings'
import { giveItemsThreads } from './parked'

// The room's own DDL for a table, read from room.ts so a test never runs
// against a copy that drifted.
export const roomTable = (name: string) =>
	new RegExp(
		`create table if not exists ${name} \\([\\s\\S]*?\\n\\t\\t\\t\\);`
	).exec(readFileSync('worker/crew/room.ts', 'utf8'))?.[0] ?? ''

// `seed` writes rows as they were before the items' migration.
export function ritualRoom(seed: (sql: Sql) => void = () => {}) {
	const db = new DatabaseSync(':memory:')
	db.exec(
		['ritual', 'parked_item', 'thread', 'message'].map(roomTable).join('\n')
	)
	db.exec('alter table message add column github text')
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	seed(sql)
	giveItemsThreads(sql, columnsOf(sql))
	return sql
}
