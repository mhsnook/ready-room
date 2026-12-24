import {
	queryOptions,
	useMutation,
	useQueryClient,
} from '@tanstack/react-query'
import { z } from 'zod'
import {
	ParkedItemSchema,
	RitualSchema,
	type RitualInputType,
	type SettleInputType,
} from '../../shared/rituals'
import { adminFetch } from './api'

// The admin's rituals. The live socket keeps them current (useCrewLive).
export const ritualsQuery = () =>
	queryOptions({
		queryKey: ['crew', 'rituals'],
		queryFn: async () =>
			z
				.object({ rituals: z.array(RitualSchema) })
				.parse(await adminFetch('crew/rituals')).rituals,
		staleTime: Infinity,
	})

// Every item a closed pull request left, in its thread, on the parked list
// or settled. The live socket keeps it current.
export const parkedQuery = () =>
	queryOptions({
		queryKey: ['crew', 'parked'],
		queryFn: async () =>
			z
				.object({ items: z.array(ParkedItemSchema) })
				.parse(await adminFetch('crew/parked')).items,
		staleTime: Infinity,
	})

function useChange<TInput>(
	queryKey: ReadonlyArray<string>,
	send: (input: TInput) => Promise<unknown>
) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: send,
		onSuccess: () => queryClient.invalidateQueries({ queryKey }),
	})
}

export const useSetRitual = (key: string) =>
	useChange(ritualsQuery().queryKey, (input: RitualInputType) =>
		adminFetch(`crew/rituals/${key}`, { method: 'PUT', json: input })
	)

export const useRestoreRitualPrompt = (key: string) =>
	useChange(ritualsQuery().queryKey, () =>
		adminFetch(`crew/rituals/${key}/prompt`, { method: 'DELETE' })
	)

export const useSettleItems = () =>
	useChange(parkedQuery().queryKey, (input: SettleInputType) =>
		adminFetch('crew/parked/settle', { method: 'POST', json: input })
	)

export const usePutBackItems = () =>
	useChange(parkedQuery().queryKey, (ids: Array<number>) =>
		adminFetch('crew/parked/put-back', { method: 'POST', json: { ids } })
	)

export const useEditParked = () =>
	useChange(parkedQuery().queryKey, (input: { id: number; text: string }) =>
		adminFetch(`crew/parked/${input.id}`, {
			method: 'PUT',
			json: { text: input.text },
		})
	)
