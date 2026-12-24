import type { QueryClient } from '@tanstack/react-query'
import { SITREP, type SharedPlaceType } from '../../shared/crew'
import {
	commonKnowledgeQuery,
	documentQuery,
	documentsQuery,
	roomQuery,
	threadsQuery,
} from './crew'
import { parkedQuery } from './rituals'

// What a shared room and its details show at once.
export const sharedRoomLoader = (
	queryClient: QueryClient,
	place: SharedPlaceType
) =>
	Promise.all([
		queryClient.ensureQueryData(roomQuery(place)),
		queryClient.ensureQueryData(threadsQuery()),
		queryClient.ensureQueryData(parkedQuery()),
		queryClient.ensureQueryData(commonKnowledgeQuery()),
		queryClient.ensureQueryData(documentsQuery()).then((documents) => {
			const sitrep = documents.find((doc) => doc.name === SITREP)
			return sitrep && queryClient.ensureQueryData(documentQuery(sitrep.id))
		}),
	])
