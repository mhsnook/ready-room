import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import type { ThreadType } from '../../shared/crew'
import { ensureThreadListed, threadsQuery } from './crew'

const empty = { threads: [], favours: [], replies: {} }

function stubFetch() {
	const paths: Array<string> = []
	vi.stubGlobal('fetch', (path: string) => {
		paths.push(path)
		return Promise.resolve(Response.json(empty))
	})
	return paths
}

afterEach(() => vi.unstubAllGlobals())

describe('a link to a thread too old for the list', () => {
	it('asks for the thread with the list, then and on every refetch', async () => {
		const paths = stubFetch()
		const client = new QueryClient()
		client.setQueryData(threadsQuery().queryKey, empty)

		await ensureThreadListed(client, 'old-root')
		await client.fetchQuery({ ...threadsQuery(), staleTime: 0 })

		expect(paths).toEqual([
			'/api/crew/threads?opened=old-root',
			'/api/crew/threads?opened=old-root',
		])
	})

	it('fetches nothing more for a thread already listed', async () => {
		const paths = stubFetch()
		const client = new QueryClient()
		client.setQueryData(threadsQuery().queryKey, {
			...empty,
			threads: [{ root: { id: 'listed' } } as ThreadType],
		})

		await ensureThreadListed(client, 'listed')

		expect(paths).toEqual([])
	})
})
