import { describe, expect, it } from 'vitest'
import type { GithubDraftType } from '../../shared/crew'
import {
	appLinksIn,
	checklistOf,
	describeIssueEdit,
	describeMilestoneEdit,
	draftText,
	filingReport,
	findPersonalData,
	githubClient,
	githubFor,
	ISSUE_LABEL,
	namedWords,
	type PeopleIndex,
} from './github'

const people: PeopleIndex = {
	usernames: new Map([
		['ana', ['sunlo']],
		['garlicface', ['sunlo']],
		['best frin', ['sunlo']],
		['month', ['sunlo', 'scenetest']],
		['rose', ['sunlo']],
		['garlic_face', ['sunlo']],
		['mon.th', ['sunlo']],
		['month2', ['sunlo']],
		['józef', ['sunlo']],
		['janeway', ['sunlo']],
	]),
	uids: new Set(['cf1f69ce-10fa-4059-8fd4-3c6dcef9ba18']),
}
const names = namedWords(['Commander Janeway', 'janeway', 'sunlo', 'Sunlo'])
const check = (text: string) => findPersonalData(text, people, names)
const refused = async (text: string) => (await check(text)).refused

describe('findPersonalData', () => {
	it('passes text that only has counts and patterns', async () => {
		expect(
			await check('3 of 4 new users stopped at the language picker on Oct 22.')
		).toEqual({ refused: null, plain: [] })
	})

	it('catches any email address', async () => {
		expect(await refused('Reported by someone@example.com')).toMatch(
			/email address/
		)
	})

	it("catches a user's id, but not other ids", async () => {
		expect(await refused('uid CF1F69CE-10FA-4059-8FD4-3C6DCEF9BA18')).toMatch(
			/user id/
		)
		expect(
			await refused('phrase 0b1c2d3e-0000-4000-8000-000000000000')
		).toBeNull()
	})

	it('catches a distinctive username as a whole word, in any case', async () => {
		expect(await refused('GarlicFace reviewed 9 cards')).toBe(
			'the username "garlicface"'
		)
		expect(await refused('then Best Frin stopped')).toMatch(/best frin/)
		expect(await refused('ana stopped')).toMatch(/"ana"/)
	})

	it('catches a username with a digit or punctuation, whatever its words', async () => {
		expect(await refused('see garlic_face.')).toMatch(/garlic_face/)
		expect(await refused('(Mon.th)')).toMatch(/mon\.th/)
		expect(await refused('month2 stopped')).toMatch(/month2/)
		expect(await refused('the garlic face')).toBeNull()
	})

	it('lets an ordinary word through as a plain word, and names it', async () => {
		expect(await check('Retention fell this Month.')).toEqual({
			refused: null,
			plain: [{ word: 'month', projects: ['sunlo', 'scenetest'] }],
		})
		expect(await check('"month", (month) and month-on-month')).toEqual({
			refused: null,
			plain: [{ word: 'month', projects: ['sunlo', 'scenetest'] }],
		})
	})

	it("lets the crew's and the projects' names through as plain words", async () => {
		expect(await check('Janeway filed this for Sunlo')).toEqual({
			refused: null,
			plain: [{ word: 'janeway', projects: ['sunlo'] }],
		})
	})

	it("takes only the admin's name from their email address", () => {
		expect([...namedWords(['Ana.Lyst@gmail.com', 'Ready Room'])]).toEqual([
			'ana',
			'lyst',
			'ready',
			'room',
		])
	})

	it('catches any username written as a handle', async () => {
		expect(await refused('thanks @month')).toBe(
			'a username written as a handle (@month)'
		)
		expect(await refused('thanks @Janeway!')).toMatch(/@janeway/)
		expect(await refused('ping x@month')).toMatch(/@month/)
		expect(await refused('an @ month later')).toBeNull()
		expect(await refused('@monthly report')).toBeNull()
		expect(await refused('@')).toBeNull()
	})

	it('refuses a distinctive username before naming a plain one', async () => {
		expect(await refused('this month garlicface left')).toMatch(/garlicface/)
	})

	it('ignores a username inside another word', async () => {
		expect(await check('the banana phrase has no translation')).toEqual({
			refused: null,
			plain: [],
		})
		expect(await check('monthly roses, prose')).toEqual({
			refused: null,
			plain: [],
		})
	})

	it('catches a username with no letter or digit in it', async () => {
		const flowers: PeopleIndex = {
			usernames: new Map([['🌸🌸', ['sunlo']]]),
			uids: new Set(),
		}
		expect(
			(await findPersonalData('🌸🌸 churned after day 3', flowers, names))
				.refused
		).toBe('the username "🌸🌸"')
	})

	it('reads a letter outside the BMP as part of a word', async () => {
		expect(await refused('mon.th𝐀 and 𝐀mon.th')).toBeNull()
		expect(await refused('mon.th 𝐀')).toMatch(/mon\.th/)
	})

	it('reads non-ASCII usernames, in either Unicode form', async () => {
		expect(await refused('JÓZEF signed up')).toMatch(/józef/)
		expect(await refused('jo\u0301zef signed up')).toMatch(/józef/)
		expect(await refused('józefina signed up')).toBeNull()
	})

	it('reads a long text against a long list of usernames quickly', async () => {
		const many: PeopleIndex = {
			usernames: new Map(
				Array.from({ length: 200_000 }, (_, i) => [`user${i}`, ['sunlo']])
			),
			uids: new Set(),
		}
		many.usernames.set('month', ['sunlo'])
		const text = 'Retention this month was flat for new users. '.repeat(2000)
		const started = performance.now()
		expect(await findPersonalData(text, many, names)).toEqual({
			refused: null,
			plain: [{ word: 'month', projects: ['sunlo'] }],
		})
		expect(await findPersonalData(`${text} user199999`, many, names)).toEqual({
			refused: 'the username "user199999"',
		})
		expect(performance.now() - started).toBeLessThan(2000)
	})
})

describe('githubFor', () => {
	const env = {
		GITHUB_REPO: 'mhsnook/sunlo',
		GITHUB_APP_ID: '123',
		GITHUB_APP_INSTALLATION_ID: '456',
	} as unknown as Env

	it('is null until every GitHub App secret is set', () => {
		expect(githubFor(env, 'mhsnook/sunlo')).toBeNull()
	})

	it('names the fix for a PKCS#1 key', () => {
		expect(() =>
			githubFor(
				{
					...env,
					GITHUB_APP_PRIVATE_KEY:
						'-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----',
				},
				'mhsnook/sunlo'
			)
		).toThrow(/PKCS#8/)
	})
})

// Records each request and answers with what `reply` returns for its route.
function fakeGithub(reply: (route: string) => unknown) {
	const calls: Array<{ route: string; params: Record<string, unknown> }> = []
	const request = (route: string, params: Record<string, unknown>) => {
		calls.push({ route, params })
		return Promise.resolve({ data: reply(route) })
	}
	return {
		calls,
		client: githubClient(
			request as unknown as Parameters<typeof githubClient>[0],
			'mhsnook/sunlo'
		),
	}
}

const epic: GithubDraftType = {
	type: 'issue',
	title: 'Onboarding that keeps people',
	body: '- [ ] Ask for a username first\n- [ ] Start a deck in one tap',
	labels: ['epic'],
	milestone: 4,
	milestoneTitle: 'November',
}

describe('githubClient', () => {
	it('files an issue with the crew label and its milestone', async () => {
		const { calls, client } = fakeGithub(() => ({
			number: 900,
			title: epic.type === 'issue' ? epic.title : '',
			html_url: 'https://github.com/mhsnook/sunlo/issues/900',
		}))
		expect(await client.file(epic)).toEqual({
			number: 900,
			url: 'https://github.com/mhsnook/sunlo/issues/900',
		})
		expect(calls[0].route).toBe('POST /repos/{owner}/{repo}/issues')
		expect(calls[0].params).toMatchObject({
			owner: 'mhsnook',
			repo: 'sunlo',
			labels: ['epic', ISSUE_LABEL],
			milestone: 4,
		})
	})

	it('files a milestone with its due date as a timestamp', async () => {
		const { calls, client } = fakeGithub(() => ({
			number: 5,
			title: 'December',
			html_url: 'https://github.com/mhsnook/sunlo/milestone/5',
		}))
		await client.file({
			type: 'milestone',
			title: 'December',
			description: 'Retention work',
			dueOn: '2026-12-20',
		})
		expect(calls[0].params).toMatchObject({
			title: 'December',
			due_on: '2026-12-20T12:00:00Z',
		})
	})

	it('reads a pull request as an issue, and says whether it merged', async () => {
		const { client } = fakeGithub(() => [
			{
				number: 812,
				title: 'Onboarding',
				state: 'closed',
				html_url: 'https://github.com/mhsnook/sunlo/pull/812',
				updated_at: '2026-10-28T09:00:00Z',
				labels: [{ name: 'epic' }, 'admin'],
				milestone: { number: 4, title: 'November' },
				pull_request: { merged_at: '2026-10-28T09:00:00Z' },
			},
		])
		const [pull] = await client.issues({ since: '2026-10-27T07:00:00Z' })
		expect(pull).toMatchObject({
			labels: ['epic', 'admin'],
			milestone: { number: 4, title: 'November' },
			pullRequest: { merged: true },
		})
	})
})

describe('filingReport', () => {
	const result = {
		number: 900,
		url: 'https://github.com/mhsnook/sunlo/issues/900',
	}

	it('says the draft was filed as written', () => {
		const text = filingReport({
			drafted: epic,
			filed: epic,
			result,
			repo: 'mhsnook/sunlo',
			by: 'sam',
			note: null,
			settled: [],
		})
		expect(text).toContain('as you wrote it')
		expect(text).toContain('mhsnook/sunlo#900')
		expect(text).not.toContain('Your draft:')
	})

	it('gives both versions when the admin changed the draft', () => {
		const filed = { ...epic, title: 'Keep new learners' }
		const text = filingReport({
			drafted: epic,
			filed,
			result,
			repo: 'mhsnook/sunlo',
			by: 'sam',
			note: null,
			settled: [],
		})
		expect(text).toContain('after changing it')
		expect(text).toContain('"title": "Onboarding that keeps people"')
		expect(text).toContain('"title": "Keep new learners"')
		expect(text).toContain('note_writing_style')
		expect(text).not.toContain('Their note')
	})

	it('names the items filing it settled', () => {
		const text = filingReport({
			drafted: epic,
			filed: epic,
			result,
			repo: 'mhsnook/sunlo',
			by: 'sam',
			note: null,
			settled: ['p#41', 'p#42'],
		})
		expect(text).toContain('That settled p#41, p#42 as filed.')
	})

	it("passes on the admin's note", () => {
		const text = filingReport({
			drafted: epic,
			filed: epic,
			result,
			repo: 'mhsnook/sunlo',
			by: 'sam',
			note: 'Good scope, keep them this size.',
			settled: [],
		})
		expect(text).toContain(
			'Their note to you, in your room: Good scope, keep them this size.'
		)
	})
})

describe('the receipt lines', () => {
	it('names each part of an issue the edit changed', () => {
		expect(
			describeIssueEdit(
				'mhsnook/sunlo#812',
				{ body: 'x', milestone: 4 },
				'November'
			)
		).toBe('edited mhsnook/sunlo#812: body; to milestone "November"')
		expect(
			describeIssueEdit(
				'mhsnook/sunlo#812',
				{ state: 'closed', labels: [] },
				null
			)
		).toBe('edited mhsnook/sunlo#812: labels to none; closed it')
	})

	it('names each part of a milestone the edit changed', () => {
		expect(
			describeMilestoneEdit('mhsnook/sunlo', 'November', {
				dueOn: '2026-11-30',
				state: 'closed',
			})
		).toBe(
			`edited mhsnook/sunlo's milestone "November": due 2026-11-30; closed it`
		)
	})
})

describe('the milestone lookup', () => {
	it('is null for a milestone the repository does not have', async () => {
		const client = githubClient(
			(() =>
				Promise.reject(
					Object.assign(new Error('Not Found'), { status: 404 })
				)) as unknown as Parameters<typeof githubClient>[0],
			'mhsnook/sunlo'
		)
		expect(await client.milestone(99)).toBeNull()
	})
})

describe('draftText', () => {
	it('checks every published field, labels included', async () => {
		expect(
			await refused(draftText({ ...epic, labels: ['epic', 'garlicface'] }))
		).toMatch(/garlicface/)
		expect(await refused(draftText(epic))).toBeNull()
	})
})

describe('checklistOf', () => {
	it('counts ticked and open boxes, with any bullet, quoted or nested', () => {
		expect(
			checklistOf(
				[
					'Steps:',
					'- [x] Ask once',
					'  - [ ] Nested step',
					'* [X] Upper-case tick',
					'1. [ ] Numbered',
					'> - [x] Quoted',
					'- not a box',
					'```',
					'- [ ] in code, not counted',
					'```',
				].join('\n')
			)
		).toEqual({ done: 3, total: 5 })
	})

	it('reads no body as no checklist', () => {
		expect(checklistOf(null)).toEqual({ done: 0, total: 0 })
	})
})

describe('appLinksIn', () => {
	it('finds links that only open in the app, once each', () => {
		const text = [
			'See [the Roadmap](doc:3) and [the thread](thread:abc-1).',
			'[an answer](msg:m1), [the room](<room:project:sunlo>), [again](doc:3)',
		].join('\n')
		expect(appLinksIn(text)).toEqual([
			'doc:3',
			'thread:abc-1',
			'msg:m1',
			'room:project:sunlo',
		])
	})

	it('finds items written as the crew writes them', () => {
		expect(appLinksIn('Covers p#41 and (p#42), not app#4 or #41.')).toEqual([
			'p#41',
			'p#42',
		])
	})

	it('leaves web links, issue numbers and plain words alone', () => {
		expect(
			appLinksIn(
				'Fixes #12, per [the docs](https://example.com/doc:1). A doc: note.'
			)
		).toEqual([])
	})
})
