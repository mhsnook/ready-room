import { describe, expect, it } from 'vitest'
import { documentHref, messageHref, threadHref } from '../../shared/crew'
import {
	documentIds,
	githubHref,
	itemHref,
	parseRef,
	resolveGithubRef,
} from './refs'

describe('parseRef', () => {
	it("reads a shared room's link, and nothing else after room:", () => {
		expect(parseRef('room:project:sunlo')).toEqual({
			kind: 'room',
			place: 'project:sunlo',
		})
		expect(parseRef('room:ready')).toEqual({ kind: 'room', place: 'ready' })
		expect(parseRef('room:room:command-1')).toBeNull()
		expect(parseRef('room:project:Sun lo')).toBeNull()
	})

	it('reads a document link and a GitHub reference', () => {
		expect(parseRef(documentHref(3))).toEqual({ kind: 'doc', id: 3 })
		expect(parseRef('DOC:12')).toEqual({ kind: 'doc', id: 12 })
		expect(parseRef(threadHref('mx64-abc12345'))).toEqual({
			kind: 'thread',
			root: 'mx64-abc12345',
		})
		expect(parseRef('thread:product-2/mx64-abc12345')).toEqual({
			kind: 'thread',
			root: 'mx64-abc12345',
		})
		expect(parseRef(messageHref('mx64-abc12345'))).toEqual({
			kind: 'message',
			id: 'mx64-abc12345',
		})
		expect(parseRef('msg:two words')).toBeNull()
		expect(parseRef(githubHref(854))).toEqual({ kind: 'github', number: 854 })
		expect(parseRef(githubHref(854, 'sunlo'))).toEqual({
			kind: 'github',
			number: 854,
			on: 'sunlo',
		})
		expect(parseRef(githubHref(3, 'mhsnook/scenetest-cli'))).toEqual({
			kind: 'github',
			number: 3,
			on: 'mhsnook/scenetest-cli',
		})
	})

	it('reads an item, and nothing else after item:', () => {
		expect(parseRef(itemHref(41))).toEqual({ kind: 'item', id: 41 })
		expect(parseRef('item:p#41')).toBeNull()
	})

	it('leaves an ordinary URL, and a target that is not an id, alone', () => {
		expect(parseRef('https://sunlo.app/doc:3')).toBe(null)
		expect(parseRef('/room/product')).toBe(null)
		expect(parseRef('doc:')).toBe(null)
		expect(parseRef('doc:roadmap')).toBe(null)
		expect(parseRef('doc:3x')).toBe(null)
		expect(parseRef('github:85x')).toBe(null)
		expect(parseRef('github:a/b/c#1')).toBe(null)
	})
})

const projects = [
	{ key: 'sunlo', repos: ['mhsnook/sunlo'] },
	{
		key: 'scenetest',
		repos: ['mhsnook/scenetest', 'mhsnook/scenetest-cli'],
	},
	{ key: 'notes', repos: [] },
]
const resolve = (
	href: string,
	scope: string | null,
	list: typeof projects = projects
) => {
	const target = parseRef(href)
	if (target?.kind !== 'github') throw new Error(href)
	return resolveGithubRef(target, list, scope)
}

describe('documentIds', () => {
	it('finds each linked document once, in any case and with a title', () => {
		expect(
			documentIds(
				'See [the Roadmap](doc:3) and [it again](DOC:3 "Roadmap"), [plan](<doc:12>), not doc:7 or [x](github:854).'
			)
		).toEqual([3, 12])
	})
})

describe('resolveGithubRef', () => {
	it("takes a bare number in the main repository of the room's project", () => {
		expect(resolve('github:851', 'sunlo')).toEqual({
			project: 'sunlo',
			repo: 'mhsnook/sunlo',
			number: 851,
		})
		expect(resolve('github:12', 'scenetest')?.repo).toBe('mhsnook/scenetest')
		expect(resolve('github:12', 'notes')).toBe(null)
	})

	it('links a bare number outside a project room only with one project', () => {
		expect(resolve('github:851', null)).toBe(null)
		expect(resolve('github:851', null, projects.slice(0, 1))?.repo).toBe(
			'mhsnook/sunlo'
		)
	})

	it("takes a project's key and a repository anywhere", () => {
		expect(resolve('github:scenetest#4', 'sunlo')).toEqual({
			project: 'scenetest',
			repo: 'mhsnook/scenetest',
			number: 4,
		})
		expect(resolve('github:MHSnook/Scenetest-CLI#3', null)).toEqual({
			project: 'scenetest',
			repo: 'mhsnook/scenetest-cli',
			number: 3,
		})
		expect(resolve('github:someone/else#3', null)).toEqual({
			project: '',
			repo: 'someone/else',
			number: 3,
		})
	})

	it('leaves a word that is no project key as plain text', () => {
		expect(resolve('github:C#7', 'sunlo')).toBe(null)
	})
})
