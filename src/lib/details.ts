import type { QueryClient } from '@tanstack/react-query'
import { projectPlace, type ProjectType } from '../../shared/crew'
import {
	charterQuery,
	commandQuery,
	commonKnowledgeQuery,
	githubLogQuery,
	painterStylesQuery,
	roomQuery,
	workspaceQuery,
} from './crew'
import { CREW, type DetailsRoom } from './documents'
import { focusQuery } from './focus'
import { handbookQuery } from './handbook'
import { dataReadersQuery } from './project-data'
import { projectsQuery } from './projects'
import { parkedQuery, ritualsQuery } from './rituals'
import { standardsQuery } from './standards'

// What a room's details read, so a page of them opens whole. Kept in step
// with `useDetailsSections`: a section added there without its query here
// still works, but shows a spinner first.
export const detailsLoader = (
	queryClient: QueryClient,
	room: DetailsRoom,
	project: ProjectType | null = null
) => {
	const ensure = queryClient.ensureQueryData.bind(queryClient)
	const shared = [ensure(projectsQuery()), ensure(standardsQuery())]
	if (project) {
		return Promise.all([
			...shared,
			ensure(focusQuery()),
			ensure(charterQuery(projectPlace(project.key))),
			ensure(parkedQuery()),
			ensure(dataReadersQuery()),
			project.repos.length ? queryClient.prefetchQuery(githubLogQuery()) : null,
		])
	}
	if (room === CREW) {
		return Promise.all([
			...shared,
			ensure(focusQuery()),
			ensure(handbookQuery()),
			ensure(commonKnowledgeQuery()),
			ensure(roomQuery()),
		])
	}
	return Promise.all([
		ensure(projectsQuery()),
		ensure(roomQuery()),
		ensure(charterQuery(room)),
		ensure(workspaceQuery(room)),
		ensure(ritualsQuery()),
		room === 'command-1' ? ensure(commandQuery()) : null,
		room === 'product-1' ? queryClient.prefetchQuery(githubLogQuery()) : null,
		room === 'product-2' ? ensure(painterStylesQuery()) : null,
	])
}
