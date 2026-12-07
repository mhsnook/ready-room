import {
	queryOptions,
	useMutation,
	useQueryClient,
} from '@tanstack/react-query'
import { z } from 'zod'
import {
	projectOfPlace,
	ProjectSchema,
	READY_ROOM,
	type ProjectType,
	type SharedPlaceType,
} from '../../shared/crew'
import { adminFetch } from './api'

const key = ['admin', 'projects']

export const projectsQuery = () =>
	queryOptions({
		queryKey: key,
		queryFn: async () =>
			z
				.object({ projects: z.array(ProjectSchema) })
				.parse(await adminFetch('projects')).projects,
	})

const useProjectsChanged = () => {
	const queryClient = useQueryClient()
	return () => queryClient.invalidateQueries({ queryKey: key })
}

export const useSaveProject = (isNew: boolean) =>
	useMutation({
		mutationFn: (project: ProjectType) =>
			isNew
				? adminFetch('projects', { method: 'POST', json: project })
				: adminFetch(`projects/${project.key}`, {
						method: 'PUT',
						json: project,
					}),
		onSuccess: useProjectsChanged(),
	})

export const useRemoveProject = () =>
	useMutation({
		mutationFn: (projectKey: string) =>
			adminFetch(`projects/${projectKey}`, { method: 'DELETE' }),
		onSuccess: useProjectsChanged(),
	})

// A project's favicon colour, by key. The design names three; any other
// project takes one of the rest by a hash of its key, so it keeps its colour.
const projectTintsByKey: Record<string, string> = {
	sunlo: 'bg-tint-gold',
	'ready-room': 'bg-tint-sky',
	emju: 'bg-tint-sea',
}
const otherTints = [
	'bg-tint-coral',
	'bg-tint-moss',
	'bg-tint-lilac',
	'bg-tint-wheat',
]

export const projectTint = (key: string) =>
	projectTintsByKey[key] ??
	otherTints[
		[...key].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) %
			otherTints.length
	]

export const projectName = (
	projects: ReadonlyArray<Pick<ProjectType, 'key' | 'name'>>,
	key: string
) => projects.find((project) => project.key === key)?.name ?? key

// As a sentence names it: "the Ready Room", "Sunlo's room".
export const sharedRoomName = (
	place: SharedPlaceType,
	projects: ReadonlyArray<Pick<ProjectType, 'key' | 'name'>>
) =>
	place === READY_ROOM
		? 'the Ready Room'
		: `${projectName(projects, projectOfPlace(place) ?? place)}'s room`
