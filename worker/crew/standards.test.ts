import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import {
	AdoptionInputSchema,
	canSweep,
	projectStanding,
	settledGrid,
	standingLine,
	type AdoptionType,
	type StandardType,
} from '../../shared/standards'
import type { Sql } from './paintings'
import {
	addStandard,
	adoptionEdit,
	decideStandard,
	editStandard,
	findStandard,
	noteStandard,
	reposToSweep,
	proposalBody,
	pruneAdoption,
	readStandards,
	setAdoption,
	standardsText,
	standardText,
	sweepTodo,
} from './standards'

const AT = '2026-12-02T10:00:00.000Z'
const ADMIN = { by: 'admin:u1', byName: 'Sam', admin: true }
const MILES = { by: 'product-1', byName: 'Miles', admin: false }

// The same tables as CrewRoom's constructor.
function room() {
	const db = new DatabaseSync(':memory:')
	db.exec(`
		create table project (key text primary key, name text not null, created_at text not null);
		create table project_repo (
			repo text primary key collate nocase, project text not null,
			position integer not null, checked_at text
		);
		create table standard (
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
		create unique index standard_name on standard (name) where status != 'dropped';
		create table standard_adoption (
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
		insert into project values ('sunlo', 'Sunlo', '1'), ('scene', 'Scenetest', '2');
		insert into project_repo values
			('mhsnook/sunlo', 'sunlo', 0, null),
			('mhsnook/scenetest', 'scene', 0, null),
			('mhsnook/scenetest-cli', 'scene', 1, null);
	`)
	const sql: Sql = <T>(
		strings: TemplateStringsArray,
		...values: Array<string | number | null>
	) => db.prepare(strings.join('?')).all(...values) as Array<T>
	return { db, sql }
}

const shipPr = {
	name: 'ship-pr',
	rule: 'Every repository has a /ship-pr skill.',
	minimal: 'A SKILL.md that runs the checks.',
	fuller: 'The checks, the PR template and the follow-ups comment.',
	detect: 'No .claude/skills/ship-pr/SKILL.md',
}

const PROJECTS = [
	{ key: 'sunlo', name: 'Sunlo', repos: ['mhsnook/sunlo'] },
	{
		key: 'scene',
		name: 'Scenetest',
		repos: ['mhsnook/scenetest', 'mhsnook/scenetest-cli'],
	},
]

const added = (sql: Sql) => {
	const result = addStandard(sql, shipPr, AT)
	if (!('id' in result)) throw new Error(result.error)
	return result.id
}

describe('keeping standards', () => {
	it("keeps the admin's at once, and refuses a name in use in any case", () => {
		const { sql } = room()
		const id = added(sql)
		expect(readStandards(sql).standards).toMatchObject([
			{
				id,
				name: 'ship-pr',
				status: 'in-force',
				proposedBy: null,
				sweep: null,
			},
		])
		expect(addStandard(sql, { ...shipPr, name: 'Ship-PR' }, AT)).toEqual({
			error: 'A standard is already named "ship-pr"',
		})
	})

	it("waits on the card for an agent's, and frees the name when dropped", () => {
		const { sql } = room()
		const proposal = addStandard(sql, shipPr, AT, {
			by: 'product-1',
			why: 'Three repositories ship by hand',
		})
		if (!('id' in proposal)) throw new Error(proposal.error)
		expect(readStandards(sql).standards[0]).toMatchObject({
			status: 'proposed',
			proposedBy: 'product-1',
			why: 'Three repositories ship by hand',
		})
		expect(
			editStandard(
				sql,
				proposal.id,
				{ ...shipPr, notes: '', status: 'in-force' },
				AT
			)
		).toEqual({
			error: 'Keep it or drop it on its card first',
			status: 409,
		})
		expect(decideStandard(sql, proposal.id, false, AT)).toBe(true)
		expect(readStandards(sql).standards).toEqual([])
		expect(findStandard(sql, proposal.id)).toBeNull()
		expect(decideStandard(sql, proposal.id, true, AT)).toBe(false)
		expect('id' in addStandard(sql, shipPr, AT)).toBe(true)
	})

	it('holds its name while it waits, and says where its card is', () => {
		const { sql } = room()
		addStandard(sql, shipPr, AT, { by: 'product-1', why: 'x' })
		expect(addStandard(sql, shipPr, AT)).toEqual({
			error:
				'Miles proposed a standard named "ship-pr": keep it or drop it on its card in Miles\'s room first',
		})
	})

	it('finds a standard named like a number by its name when no id answers', () => {
		const { sql } = room()
		const id = added(sql)
		addStandard(sql, { ...shipPr, name: '2027' }, AT)
		expect(findStandard(sql, '2027')?.name).toBe('2027')
		expect(findStandard(sql, String(id))?.name).toBe('ship-pr')
	})

	it("keeps the notes when the admin's edit leaves them out", () => {
		const { sql } = room()
		const id = added(sql)
		noteStandard(sql, id, 'Written by Miles meanwhile', AT)
		editStandard(sql, id, { ...shipPr, rule: 'Edited', status: 'in-force' }, AT)
		expect(findStandard(sql, id)).toMatchObject({
			rule: 'Edited',
			notes: 'Written by Miles meanwhile',
		})
		editStandard(sql, id, { ...shipPr, notes: '', status: 'in-force' }, AT)
		expect(findStandard(sql, id)?.notes).toBe('')
	})

	it('edits and retires one, and finds one by id or name', () => {
		const { sql } = room()
		const id = added(sql)
		expect(
			editStandard(
				sql,
				id,
				{ ...shipPr, rule: 'New rule', notes: 'n', status: 'retired' },
				AT
			)
		).toEqual({ ok: true })
		expect(findStandard(sql, 'SHIP-PR')).toMatchObject({
			id,
			rule: 'New rule',
			notes: 'n',
			status: 'retired',
		})
		expect(findStandard(sql, String(id))?.name).toBe('ship-pr')
		expect(
			editStandard(sql, 99, { ...shipPr, notes: '', status: 'retired' }, AT)
		).toMatchObject({
			status: 404,
		})
	})

	it('writes notes only on a standard in force', () => {
		const { sql } = room()
		const id = added(sql)
		expect(noteStandard(sql, id, 'The skill lives in .claude/', AT)).toBe(true)
		expect(findStandard(sql, id)?.notes).toBe('The skill lives in .claude/')
		editStandard(sql, id, { ...shipPr, notes: '', status: 'retired' }, AT)
		expect(noteStandard(sql, id, 'later', AT)).toBe(false)
	})
})

describe("a repository's adoption", () => {
	it('records the repository as its project lists it, with who set it', () => {
		const { sql } = room()
		const id = added(sql)
		const set = setAdoption(
			sql,
			id,
			{
				repo: 'MHSNOOK/Sunlo',
				state: 'meets',
				note: '',
				reviewAt: '2027-01-01',
			},
			MILES,
			AT
		)
		expect(set).toMatchObject({
			ok: true,
			project: 'sunlo',
			repo: 'mhsnook/sunlo',
		})
		expect(readStandards(sql).adoption).toEqual([
			{
				standard: id,
				project: 'sunlo',
				repo: 'mhsnook/sunlo',
				state: 'meets',
				note: '',
				// Only a repository that differs keeps a review day.
				reviewAt: null,
				by: 'product-1',
				byName: 'Miles',
				at: AT,
			},
		])
	})

	it('refuses a repository no project lists, and a standard not in force', () => {
		const { sql } = room()
		const id = added(sql)
		const change = {
			repo: 'someone/else',
			state: 'meets' as const,
			note: '',
			reviewAt: null,
		}
		expect(setAdoption(sql, id, change, ADMIN, AT)).toMatchObject({
			ok: false,
			status: 404,
		})
		editStandard(sql, id, { ...shipPr, notes: '', status: 'retired' }, AT)
		expect(
			setAdoption(sql, id, { ...change, repo: 'mhsnook/sunlo' }, ADMIN, AT)
		).toMatchObject({ ok: false, status: 409 })
	})

	it('leaves differing to the admin: an agent neither sets it nor undoes it', () => {
		const { sql } = room()
		const id = added(sql)
		const differs = {
			repo: 'mhsnook/sunlo',
			state: 'differs' as const,
			note: 'Ships from the release manager skill',
			reviewAt: '2027-03-01',
		}
		expect(setAdoption(sql, id, differs, MILES, AT)).toMatchObject({
			ok: false,
			status: 403,
		})
		expect(setAdoption(sql, id, differs, ADMIN, AT)).toMatchObject({ ok: true })
		expect(
			setAdoption(
				sql,
				id,
				{ ...differs, state: 'meets', reviewAt: null },
				MILES,
				AT
			)
		).toMatchObject({ ok: false, status: 403 })
		expect(readStandards(sql).adoption[0]).toMatchObject({
			state: 'differs',
			reviewAt: '2027-03-01',
			by: 'admin:u1',
		})
		expect(
			setAdoption(
				sql,
				id,
				{ ...differs, state: 'not-yet', reviewAt: null },
				ADMIN,
				AT
			)
		).toMatchObject({ ok: true })
		expect(readStandards(sql).adoption[0]).toMatchObject({
			state: 'not-yet',
			reviewAt: null,
		})
	})

	it("drops a repository's rows when a project stops listing it, and keeps a retired standard's", () => {
		const { sql } = room()
		const id = added(sql)
		for (const repo of [
			'mhsnook/sunlo',
			'mhsnook/scenetest',
			'mhsnook/scenetest-cli',
		]) {
			setAdoption(
				sql,
				id,
				{ repo, state: 'meets', note: '', reviewAt: null },
				ADMIN,
				AT
			)
		}
		editStandard(sql, id, { ...shipPr, notes: '', status: 'retired' }, AT)
		expect(pruneAdoption(sql)).toBe(0)
		sql`delete from project_repo where repo = 'mhsnook/scenetest-cli'`
		sql`delete from project_repo where project = 'sunlo'`
		expect(pruneAdoption(sql)).toBe(2)
		expect(readStandards(sql).adoption.map((row) => row.repo)).toEqual([
			'mhsnook/scenetest',
		])
		// Moved to another project: the rows were the old project's.
		sql`update project_repo set project = 'sunlo' where repo = 'mhsnook/scenetest'`
		expect(pruneAdoption(sql)).toBe(1)
	})

	it("writes the receipt's line", () => {
		expect(
			adoptionEdit(
				{ name: 'ship-pr' },
				{ repo: 'mhsnook/sunlo', state: 'delegated', note: 'mhsnook/.github' }
			)
		).toBe(
			'set mhsnook/sunlo to "delegated" on the standard "ship-pr" (mhsnook/.github)'
		)
	})
})

const parse = (input: object) =>
	AdoptionInputSchema.safeParse({ repo: 'mhsnook/sunlo', note: '', ...input })

describe('what the admin sends for an adoption', () => {
	it('needs what a delegation is to, and why and when for a difference', () => {
		expect(parse({ state: 'delegated' }).success).toBe(false)
		expect(parse({ state: 'delegated', note: 'mhsnook/.github' }).success).toBe(
			true
		)
		expect(parse({ state: 'differs', note: 'Why' }).success).toBe(false)
		expect(parse({ state: 'differs', reviewAt: '2027-03-01' }).success).toBe(
			false
		)
		expect(
			parse({ state: 'differs', note: 'Why', reviewAt: '2027-02-30' }).success
		).toBe(false)
		// A malformed day fails the schema rather than throwing.
		expect(
			parse({ state: 'differs', note: 'Why', reviewAt: '2024-13-01' }).success
		).toBe(false)
		expect(
			parse({ state: 'differs', note: 'Why', reviewAt: 'abc' }).success
		).toBe(false)
		expect(
			parse({ state: 'differs', note: 'Why', reviewAt: '2027-03-01' }).data
		).toMatchObject({
			reviewAt: '2027-03-01',
		})
	})

	it('keeps a review day only for a difference', () => {
		expect(
			parse({ state: 'meets', reviewAt: '2027-03-01' }).data?.reviewAt
		).toBeNull()
	})
})

const standard = (over: Partial<StandardType>): StandardType => ({
	id: 1,
	name: 'ship-pr',
	rule: 'Every repository has a /ship-pr skill.',
	minimal: '',
	fuller: '',
	detect: '',
	notes: '',
	status: 'in-force',
	proposedBy: null,
	why: null,
	sweep: null,
	at: AT,
	updatedAt: AT,
	...over,
})

const row = (over: Partial<AdoptionType>): AdoptionType => ({
	standard: 1,
	project: 'sunlo',
	repo: 'mhsnook/sunlo',
	state: 'meets',
	note: '',
	reviewAt: null,
	by: 'admin:u1',
	byName: 'Sam',
	at: AT,
	...over,
})

describe("a project's standing", () => {
	const standards = [
		standard({}),
		standard({ id: 2, name: 'scan' }),
		standard({ id: 3, status: 'retired' }),
	]

	it('counts the standards a repository has not got to, and the overdue reviews', () => {
		const adoption = [
			row({ repo: 'mhsnook/scenetest', project: 'scene' }),
			row({
				standard: 2,
				repo: 'mhsnook/scenetest',
				project: 'scene',
				state: 'differs',
				reviewAt: '2026-12-01',
			}),
			row({
				standard: 2,
				repo: 'mhsnook/scenetest-cli',
				project: 'scene',
				state: 'not-yet',
				note: 'Drafted',
			}),
		]
		const standing = projectStanding(
			standards,
			adoption,
			PROJECTS[1].repos,
			'2026-12-02'
		)
		expect(standing).toEqual({ notYet: 2, overdue: 1 })
		expect(standingLine(standing)).toBe(
			'2 standards not yet met, 1 review overdue'
		)
		expect(
			projectStanding(standards, adoption, PROJECTS[1].repos, '2026-12-01')
				.overdue
		).toBe(0)
		expect(standingLine({ notYet: 1, overdue: 0 })).toBe(
			'1 standard not yet met'
		)
		expect(standingLine({ notYet: 0, overdue: 0 })).toBe(
			'every standard settled'
		)
	})

	it('counts a repository settled when it meets, delegates or differs', () => {
		const repos = ['acme/kettle', 'acme/kettle-cli', 'acme/teapot']
		const adoption = [
			row({ repo: 'acme/kettle', state: 'meets' }),
			row({ repo: 'acme/kettle-cli', state: 'not-yet', note: 'Drafted' }),
			row({ standard: 2, repo: 'ACME/kettle', state: 'delegated' }),
			row({ standard: 2, repo: 'acme/teapot', state: 'differs' }),
		]
		expect(settledGrid(standards.slice(0, 2), adoption, repos)).toEqual([
			[true, false, false],
			[true, false, true],
		])
	})

	it('sweeps the repositories nobody has started on, oldest project first', () => {
		expect(
			reposToSweep(
				{ id: 1 },
				[
					row({ repo: 'mhsnook/scenetest', project: 'scene' }),
					row({ state: 'not-yet', note: 'Issue drafted' }),
					row({
						repo: 'mhsnook/scenetest-cli',
						project: 'scene',
						state: 'not-yet',
					}),
				],
				PROJECTS
			)
		).toEqual(['mhsnook/scenetest-cli'])
	})
})

describe('sweeps', () => {
	it('go only to a started agent that drafts on GitHub', () => {
		expect(canSweep('product-1')).toBe(true)
		expect(canSweep('command-1')).toBe(false)
		expect(canSweep('product-2')).toBe(false)
	})

	it('give a to-do of at most 200 characters', () => {
		expect(sweepTodo({ id: 3, name: 'ship-pr' }, ['mhsnook/sunlo'])).toBe(
			'Sweep the standard "ship-pr" (read_standard 3) across mhsnook/sunlo'
		)
		const many = Array.from({ length: 12 }, (_, i) => `mhsnook/repository-${i}`)
		const todo = sweepTodo({ id: 3, name: 'ship-pr' }, many)
		expect(todo).toBe(
			'Sweep the standard "ship-pr" (read_standard 3) across 12 repositories'
		)
	})
})

describe("the briefing's section", () => {
	const input = (over: {
		standards?: Array<StandardType>
		adoption?: Array<AdoptionType>
	}) => ({
		standards: over.standards ?? [standard({})],
		adoption: over.adoption ?? [],
		projects: [...PROJECTS, { key: 'empty', name: 'Empty', repos: [] }],
		today: '2026-12-02',
	})

	it('says when there are none', () => {
		expect(
			standardsText(input({ standards: [] }), 'product-1', null)
		).toContain('The admin keeps no standards yet.')
	})

	it('holds a line per project with repositories, and nothing more when no project room woke the run', () => {
		const text = standardsText(
			input({
				adoption: [
					row({}),
					row({ repo: 'mhsnook/scenetest', project: 'scene' }),
				],
			}),
			'product-2',
			null
		)
		expect(text).toContain('- Sunlo (`sunlo`): every standard settled.')
		expect(text).toContain('- Scenetest (`scene`): 1 standard not yet met.')
		expect(text).not.toContain('Empty')
		expect(text).not.toContain('This run was woken')
		expect(text).not.toContain('sweep these')
	})

	it("gives the woken-in project's standards, with the admin's sign-off and review", () => {
		const text = standardsText(
			input({
				adoption: [
					row({
						repo: 'mhsnook/scenetest',
						project: 'scene',
						state: 'differs',
						note: 'Ships from\nthe release skill',
						reviewAt: '2026-11-30',
					}),
				],
			}),
			'product-2',
			'scene'
		)
		expect(text).toContain(
			`This run was woken in Scenetest's room. The standards for its repositories:\n- "ship-pr" (standard 1): Every repository has a /ship-pr skill. mhsnook/scenetest: differs with the admin's sign-off, review overdue since 2026-11-30: Ships from the release skill. mhsnook/scenetest-cli: not yet.`
		)
	})

	it("lists the agent's own sweeps with the repositories nobody has started on", () => {
		const swept = input({
			standards: [standard({ sweep: { agent: 'product-1', at: AT } })],
			adoption: [
				row({}),
				row({
					repo: 'mhsnook/scenetest',
					project: 'scene',
					state: 'not-yet',
					note: 'Issue drafted',
				}),
			],
		})
		expect(standardsText(swept, 'product-1', null)).toContain(
			'- "ship-pr" (standard 1): mhsnook/scenetest-cli.'
		)
		expect(standardsText(swept, 'command-1', null)).not.toContain('sweep these')
	})

	it('drops a sweep once every repository is started on or settled', () => {
		const swept = input({
			standards: [standard({ sweep: { agent: 'product-1', at: AT } })],
			adoption: [
				row({}),
				row({
					repo: 'mhsnook/scenetest',
					project: 'scene',
					state: 'delegated',
					note: 'x',
				}),
				row({
					repo: 'mhsnook/scenetest-cli',
					project: 'scene',
					state: 'not-yet',
					note: 'Issue drafted',
				}),
			],
		})
		expect(standardsText(swept, 'product-1', null)).not.toContain('sweep these')
	})
})

describe('read_standard', () => {
	it('has every section, and every repository of every project', () => {
		const text = standardText(
			standard({
				detect: 'No SKILL.md',
				notes: '',
				sweep: { agent: 'product-1', at: AT },
			}),
			[row({ state: 'delegated', note: 'mhsnook/.github', byName: 'Miles' })],
			PROJECTS,
			'2026-12-02'
		)
		expect(text).toContain('# Standard 1: "ship-pr", in force')
		expect(text).toContain(
			'The admin asked Miles to sweep it across the repositories on 2026-12-02.'
		)
		expect(text).toContain('## How to detect the old pattern\n\nNo SKILL.md')
		expect(text).toContain('## Notes from adopting it\n\n(none written)')
		expect(text).toContain(
			'- Sunlo (`sunlo`), mhsnook/sunlo: delegated: mhsnook/.github (set by Miles on 2026-12-02)'
		)
		expect(text).toContain(
			'- Scenetest (`scene`), mhsnook/scenetest-cli: not yet'
		)
	})
})

describe("a proposal's card", () => {
	it('carries the rule, why, and whatever else the agent wrote', () => {
		expect(
			proposalBody(
				{ ...shipPr, minimal: '', fuller: '' },
				'Three repositories ship by hand'
			)
		).toBe(
			'Every repository has a /ship-pr skill.\n\nThree repositories ship by hand\n\n**How to detect the old pattern**\n\nNo .claude/skills/ship-pr/SKILL.md'
		)
	})
})
