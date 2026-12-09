import { type FormEvent, type ReactNode, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toastError, toastSuccess } from '@/components/ui/sonner'
import { ProjectSchema, type ProjectType } from '../../shared/crew'
import { useRemoveProject, useSaveProject } from '@/lib/projects'

const blank = { key: '', name: '', repos: '', url: '', description: '' }

// The repositories field is one line: "owner/name, owner/other".
const reposOf = (text: string) => text.split(/[\s,]+/).filter(Boolean)

// One project's fields, or the form that adds one when `project` is null.
// A project's key is its address, so it is set once.
export function ProjectForm({
	project,
	onAdded,
}: {
	project: ProjectType | null
	onAdded?: (project: ProjectType) => void
}) {
	const save = useSaveProject(!project)
	const remove = useRemoveProject()
	const [draft, setDraft] = useState(() =>
		project
			? { ...project, repos: project.repos.join(', '), url: project.url ?? '' }
			: blank
	)
	const set = (field: keyof typeof blank) => (value: string) =>
		setDraft((draft) => ({ ...draft, [field]: value }))
	const id = (field: string) => `project-${project?.key ?? 'new'}-${field}`

	const submit = (event: FormEvent) => {
		event.preventDefault()
		const parsed = ProjectSchema.safeParse({
			...draft,
			repos: reposOf(draft.repos),
			url: draft.url.trim() || null,
		})
		if (!parsed.success) {
			const issue = parsed.error.issues[0]
			toastError(`${issue.path.join('.')}: ${issue.message}`)
			return
		}
		save.mutate(parsed.data, {
			onSuccess: () => {
				toastSuccess(project ? 'Saved' : `Added ${parsed.data.name}`)
				if (!project) {
					setDraft(blank)
					onAdded?.(parsed.data)
				}
			},
			onError: (error) => toastError(error.message),
		})
	}

	return (
		<form
			onSubmit={submit}
			className="bg-card space-y-3 rounded-lg border p-4"
			data-testid="project-form"
			data-key={project?.key ?? 'new'}
		>
			<h2 className="font-semibold">
				{project ? project.name : 'Add a project'}
			</h2>
			<div className="grid gap-3 sm:grid-cols-2">
				<Field id={id('name')} label="Name">
					<Input
						id={id('name')}
						value={draft.name}
						onChange={(event) => set('name')(event.target.value)}
						placeholder="Sunlo"
						required
					/>
				</Field>
				<Field id={id('key')} label="Key">
					<Input
						id={id('key')}
						value={draft.key}
						onChange={(event) => set('key')(event.target.value)}
						placeholder="sunlo"
						disabled={!!project}
						required
					/>
				</Field>
				<Field id={id('repos')} label="GitHub repositories, the main one first">
					<Input
						id={id('repos')}
						value={draft.repos}
						onChange={(event) => set('repos')(event.target.value)}
						placeholder="owner/name, owner/another"
					/>
				</Field>
				<Field id={id('url')} label="Where it runs">
					<Input
						id={id('url')}
						value={draft.url}
						onChange={(event) => set('url')(event.target.value)}
						placeholder="https://example.com"
					/>
				</Field>
			</div>
			<Field id={id('description')} label="What it is">
				<Textarea
					id={id('description')}
					value={draft.description}
					onChange={(event) => set('description')(event.target.value)}
					placeholder="What the app does and who it is for, in a few sentences."
					rows={3}
				/>
			</Field>
			<div className="flex justify-end gap-2">
				{project && (
					<Button
						type="button"
						variant="ghost"
						disabled={remove.isPending}
						data-testid="project-remove"
						onClick={() => {
							if (!window.confirm(`Remove ${project.name}?`)) return
							remove.mutate(project.key, {
								onError: (error) => toastError(error.message),
							})
						}}
					>
						Remove
					</Button>
				)}
				<Button
					type="submit"
					disabled={save.isPending}
					data-testid="project-save"
				>
					{project ? 'Save' : 'Add'}
				</Button>
			</div>
		</form>
	)
}

function Field({
	id,
	label,
	children,
}: {
	id: string
	label: string
	children: ReactNode
}) {
	return (
		<div className="space-y-1">
			<Label htmlFor={id}>{label}</Label>
			{children}
		</div>
	)
}
