import { stringify } from 'yaml'
import { crewKeys, displayName } from '../../shared/crew'
import { handbookKeepsakes } from './handbook'
import type { Sql } from './paintings'

type Row = Record<string, string | number | null>

// Ids and empty fields are noise to someone reading the file.
const tidy = (row: Row, ...drop: Array<string>) =>
	Object.fromEntries(
		Object.entries(row).filter(
			([key, value]) => value !== null && value !== '' && !drop.includes(key)
		)
	)

const byAgent = (rows: Array<Row>, agent: string) =>
	rows
		.filter((row) => row.agent === agent)
		.map((row) => tidy(row, 'id', 'agent'))

// Everything the admin wrote or the crew kept, without messages, runs or
// pictures: a copy to read through before the room starts again.
export function keepsakes(sql: Sql, at: string) {
	const character = sql<Row>`select * from character`
	const memory = sql<Row>`select * from memory order by id`
	const todo = sql<Row>`select * from todo order by id`
	const openItem = sql<Row>`select * from open_item order by id`
	return {
		exported_at: at,
		agents: crewKeys.map((agent) => ({
			agent,
			name: displayName(agent),
			// A rewrite the admin made before characters were fixed in code.
			character: character.find((row) => row.agent === agent)?.text ?? null,
			memory: byAgent(memory, agent),
			todo: byAgent(todo, agent).map((row) =>
				Object.assign(row, { done: row.done === 1 })
			),
			open_items: byAgent(openItem, agent),
		})),
		common_knowledge: sql<Row>`
			select text from common_knowledge order by id`.map((row) => row.text),
		charter: sql<Row>`select * from charter order by room, id`.map((row) =>
			tidy(row, 'id')
		),
		projects: sql<Row>`select * from project order by created_at`.map((row) =>
			Object.assign(tidy(row), {
				repos: sql<{ repo: string }>`
					select repo from project_repo where project = ${row.key}
					order by position`.map((repo) => repo.repo),
			})
		),
		focus: sql<Row>`select * from focus order by project`.map((row) =>
			tidy(row)
		),
		standards: sql<Row>`
			select * from standard where status != 'dropped' order by id`.map((row) =>
			Object.assign(tidy(row, 'id'), {
				adoption: sql<Row>`
						select * from standard_adoption where standard = ${row.id}
						order by project, repo`.map((adoption) =>
					tidy(adoption, 'standard')
				),
			})
		),
		painter_styles: sql<Row>`select * from painter_style order by id`.map(
			(row) => tidy(row, 'id', 'examples')
		),
		documents: sql<Row>`
			select d.room, d.name, r.text, r.by_name, r.at
			from document d
			left join document_revision r
				on r.document = d.id and r.revision = d.revision
			order by d.room, d.name`.map((row) => tidy(row)),
		handbook: handbookKeepsakes(sql),
	}
}

export const keepsakesYaml = (sql: Sql, at: string) =>
	stringify(keepsakes(sql, at), { lineWidth: 0 })
