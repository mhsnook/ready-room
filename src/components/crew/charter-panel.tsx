import { useState } from 'react'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select'
import { toastError, toastSuccess } from '@/components/ui/sonner'
import {
	displayName,
	projectPlace,
	PROJECT_RULES_MAX,
	rulesThatFit,
	type CharterEntryType,
	type ProjectType,
	type RoomKey,
} from '../../../shared/crew'
import {
	charterQuery,
	roomQuery,
	useAddCharter,
	useEditCharter,
	commandQuery,
	useRequestBrief,
	useSetCap,
	useSetTimezone,
} from '@/lib/crew'
import { dayLabel } from '@/lib/format'
import { EditableEntry } from './editable-entry'
import { AddEntry } from './workspace-parts'

// What a room knows about the admin, in its room log. The admin writes and
// edits it directly; the room's officers can only propose entries.
export function CharterPanel({ room }: { room: RoomKey }) {
	const { data: charter } = useSuspenseQuery(charterQuery(room))
	const add = useAddCharter(room)
	const kept = charter.filter((entry) => entry.status === 'kept')
	const proposed = charter.filter((entry) => entry.status === 'proposed')
	return (
		<section className="space-y-3" data-testid="charter-panel" data-key={room}>
			<h2 className="text-muted-foreground text-sm font-semibold">
				The charter: what {displayName(room)} knows about you · {kept.length}
			</h2>
			{kept.length ? (
				<ul className="space-y-2">
					{kept.map((entry) => (
						<CharterEntry key={entry.id} entry={entry} />
					))}
				</ul>
			) : (
				<p className="text-muted-foreground text-sm">
					Nothing yet. {displayName(room)} proposes principles and lessons as it
					learns how you decide, and they land here when you keep them.
				</p>
			)}
			{proposed.length > 0 && (
				<p className="text-muted-foreground text-sm">
					{proposed.length} more waiting for you in the room.
				</p>
			)}
			<AddEntry
				placeholder="Something about how you decide, or what you value"
				label="Add a charter entry"
				buttons={[
					{
						label: 'Add a principle',
						onAdd: (text) => add.mutateAsync({ kind: 'principle', text }),
					},
					{
						label: 'Add a lesson',
						onAdd: (text) => add.mutateAsync({ kind: 'lesson', text }),
					},
				]}
				busy={add.isPending}
				testId="charter-add"
			/>
		</section>
	)
}

// What holds for one project alone, in its room's details. Only the admin
// writes these; every agent reads them under the project in its briefing.
export function ProjectRulesPanel({ project }: { project: ProjectType }) {
	const place = projectPlace(project.key)
	const { data: charter } = useSuspenseQuery(charterQuery(place))
	const add = useAddCharter(place)
	const rules = charter.filter((entry) => entry.status === 'kept')
	const left = rules.length - rulesThatFit(rules.map((rule) => rule.text))
	return (
		<section
			className="space-y-3"
			data-testid="project-rules"
			data-key={project.key}
		>
			<h2 className="text-muted-foreground text-sm font-semibold">
				{project.name}'s charter: rules for this project · {rules.length}
			</h2>
			<p className="text-muted-foreground text-sm">
				What holds for {project.name} alone, such as a different standard, why,
				and when to look at it again. Every agent reads these at the start of
				every run, and they hold over the crew's charter where the two differ.
			</p>
			{rules.length > 0 && (
				<ul className="space-y-2">
					{rules.map((entry) => (
						<CharterEntry key={entry.id} entry={entry} />
					))}
				</ul>
			)}
			{left > 0 && (
				<p
					className="text-muted-foreground text-sm"
					data-testid="project-rules-over"
				>
					Agents read the first {PROJECT_RULES_MAX.toLocaleString()} characters,
					so the last {left === 1 ? 'rule does' : `${left} rules do`} not reach
					them. Shorten or drop some to make room.
				</p>
			)}
			<AddEntry
				placeholder="A rule for this project, and why"
				label="Add a rule for this project"
				buttons={[
					{
						label: 'Add a rule',
						onAdd: (text) => add.mutateAsync({ text }),
					},
				]}
				busy={add.isPending}
				testId="project-rules-add"
			/>
		</section>
	)
}

function CharterEntry({ entry }: { entry: CharterEntryType }) {
	const edit = useEditCharter()
	return (
		<EditableEntry
			id={entry.id}
			text={entry.text}
			label={entry.kind === 'rule' ? 'Project rule' : 'Charter entry'}
			leading={
				entry.kind !== 'rule' && (
					<span className="text-muted-foreground w-16 shrink-0 text-xs capitalize">
						{entry.kind}
					</span>
				)
			}
			busy={edit.isPending}
			onSave={(text) => edit.mutateAsync({ id: entry.id, text })}
			onDelete={() => edit.mutateAsync({ id: entry.id, status: 'dropped' })}
			deleteLabel="Drop this entry"
			className="bg-card rounded border p-3"
			testId="charter-entry"
		>
			{entry.text}
			{entry.keptAt && (
				<span className="text-muted-foreground ms-2 text-xs">
					kept {dayLabel(entry.keptAt)}
				</span>
			)}
		</EditableEntry>
	)
}

// Chromium's list leaves out UTC, which the room accepts.
const timezones = [
	'UTC',
	...(typeof Intl.supportedValuesOf === 'function'
		? Intl.supportedValuesOf('timeZone')
		: []),
]
const zoneOptions = timezones.map((zone) => (
	<SelectItem key={zone} value={zone}>
		{zone}
	</SelectItem>
))

// The admin's time zone, which the weekly brief and meeting keep time in.
export function TimeZoneSetting() {
	const { data: room } = useQuery(roomQuery())
	const setTimezone = useSetTimezone()
	const [draft, setDraft] = useState<string | null>(null)
	const current = room?.weekly.timezone ?? ''
	const value = draft ?? current
	return (
		<form
			className="flex flex-wrap items-center gap-2 pt-2 text-sm"
			onSubmit={(event) => {
				event.preventDefault()
				setTimezone.mutate(value, {
					onSuccess: () => {
						setDraft(null)
						toastSuccess('Time zone saved')
					},
					onError: (error) => toastError(error.message),
				})
			}}
		>
			<label htmlFor="brief-timezone" className="text-muted-foreground">
				The weekly brief comes on Sunday at 04:00 in
			</label>
			<Select value={value} onValueChange={(zone) => setDraft(zone as string)}>
				<SelectTrigger
					id="brief-timezone"
					className="h-9 w-56 border"
					data-testid="brief-timezone"
				>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{current && !timezones.includes(current) && (
						<SelectItem value={current}>{current}</SelectItem>
					)}
					{zoneOptions}
				</SelectContent>
			</Select>
			{draft !== null && draft !== current && (
				<Button size="sm" type="submit" disabled={setTimezone.isPending}>
					Save
				</Button>
			)}
		</form>
	)
}

// How many milestones, and how many epics, may be open at once across the
// active projects; the first officer argues for it in the weekly meeting.
export function OpenWorkCap() {
	const { data: command } = useQuery(commandQuery())
	const setCap = useSetCap()
	const [draft, setDraft] = useState<string | null>(null)
	const current = command?.cap?.toString() ?? ''
	const value = draft ?? current
	return (
		<form
			className="flex flex-wrap items-center gap-2 pt-2 text-sm"
			onSubmit={(event) => {
				event.preventDefault()
				setCap.mutate(value ? Number(value) : null, {
					onSuccess: () => {
						setDraft(null)
						toastSuccess('Cap saved')
					},
					onError: (error) => toastError(error.message),
				})
			}}
		>
			<label htmlFor="open-work-cap" className="text-muted-foreground">
				Open milestones, and open epics, at most
			</label>
			<Input
				id="open-work-cap"
				type="number"
				min={1}
				max={20}
				value={value}
				onChange={(event) => setDraft(event.target.value)}
				placeholder="No cap"
				className="w-24"
				data-testid="open-work-cap"
			/>
			{draft !== null && draft !== current && (
				<Button
					size="sm"
					type="submit"
					disabled={setCap.isPending}
					data-testid="open-work-cap-save"
				>
					Save
				</Button>
			)}
		</form>
	)
}

// A brief outside the schedule, such as on a preview, which runs no crons.
// It is a paid run, so it asks once per click.
export function BriefNow() {
	const request = useRequestBrief()
	const firstOfficer = displayName('command-1')
	return (
		<Button
			size="sm"
			type="button"
			variant="ghost"
			disabled={request.isPending}
			data-testid="brief-now"
			onClick={() =>
				request.mutate(undefined, {
					onSuccess: () =>
						toastSuccess(
							`${firstOfficer} is writing this week’s brief in the Ready Room`
						),
					onError: (error) => toastError(error.message),
				})
			}
		>
			Ask {firstOfficer} for the brief now
		</Button>
	)
}
