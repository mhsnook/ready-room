import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { Sql } from './paintings'

// The room's own DDL for a table, read from room.ts so a test never runs
// against a copy that drifted.
export const roomTable = (name: string) =>
	new RegExp(
		`create table if not exists ${name} \\([\\s\\S]*?\\n\\t\\t\\t\\);`
	).exec(readFileSync('worker/crew/room.ts', 'utf8'))?.[0] ?? ''

export function ritualRoom() {
	const db = new DatabaseSync(':memory:')
	db.exec(`${roomTable('ritual')}\n${roomTable('parked_item')}`)
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	return sql
}
