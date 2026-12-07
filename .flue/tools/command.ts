import { defineTool } from '@flue/runtime'
import * as v from 'valibot'
import {
	crewKeys,
	displayName,
	WEEKLY_PLAN_MAX,
	handleOf,
	resolveHandle,
} from '../../shared/crew'
import type { RunKey } from '../../worker/crew/runs'
import {
	COACH,
	LOG_ENTRY_MAX,
	MEETING_SUMMARY_MAX,
} from '../../shared/weekly-plan'
import { roomFor, wake } from '../crew'
import { assertBlocks, Text } from './posting'

// The weekly cycle, which the first officer runs.
export function firstOfficerTools(run: RunKey) {
	const writeBrief = defineTool({
		name: 'write_brief',
		description:
			"Post this week's brief in the Ready Room, across every project: for each active project, where it stands against its focus and milestone, what moved, what is stuck and what waits on the admin; a line for each parked project; then what holds across projects, and the agenda for the weekly meeting. Give each active project its own part in `projects`, which goes in that project's room, and keep the cross-project view in `body`. The room adds its numbers after each text and links each project's part from the brief, so do not copy the numbers out.",
		input: v.object({
			title: v.pipe(Text, v.maxLength(140)),
			body: v.pipe(Text, v.maxLength(8000)),
			projects: v.optional(
				v.pipe(
					v.array(
						v.object({
							// A project's key, as the brief's numbers give it.
							project: v.pipe(v.string(), v.maxLength(60)),
							body: v.pipe(Text, v.maxLength(4000)),
						})
					),
					v.maxLength(10)
				),
				[]
			),
		}),
		durable: true,
		async run({ data, step }) {
			assertBlocks(data.body)
			for (const part of data.projects) assertBlocks(part.body)
			const posted = await step.do('brief', async () =>
				(await roomFor()).recordBrief(data)
			)
			if (!posted.ok) return posted.error
			return { output: { messageId: posted.messageId } }
		},
	})

	const startMeeting = defineTool({
		name: 'start_meeting',
		description:
			"Hold the weekly meeting with the admin when they ask for it anywhere but the \"Start the weekly meeting\" button (\"what have we got?\"). In a thread with the admin, that thread becomes the meeting; anywhere else, the meeting opens in a thread of its own in the Ready Room and you continue there. In the meeting's thread it returns what the room counted: today's date and the last meeting's, your brief, each project's milestones and epics on GitHub with how far each epic's checklist is ticked, its focus and open work, what moved since the last meeting, the cap on open milestones and epics, parked follow-ups and feedback waiting, last week's plan, the end of the attention log, and the admin's coach prompt, which you follow. A meeting the admin started with the button already has all this in your briefing; call it there only to read the numbers again.",
		input: v.object({}),
		async run() {
			const begun = await (await roomFor()).beginMeeting(COACH, run)
			if (!begun.ok) return begun.error
			await wake(begun.wake, displayName(COACH))
			return begun.text
		},
	})

	const closeMeeting = defineTool({
		name: 'close_meeting',
		description: `Close the weekly meeting once the admin agrees the plan. \`plan\` replaces the weekly plan, which every crew member reads at the top of every run: a Markdown list with an item for each day or pair of days, naming the project and the two or three items that matter (issues and pull requests as sunlo#12), an item for any break, then the advice, at most ${WEEKLY_PLAN_MAX} characters in all. \`log\` is this week's entry in the attention log: what shipped, what stayed open, signs of order or of thrash, and anything that fizzled. \`summary\` is one line for the Ready Room, which links the plan and this meeting. \`directives\` go to a crew member only where the plan gives them something specific: the priority in a sentence, and any suggested edits as a short list, each marked as a command or a suggestion.`,
		input: v.object({
			plan: v.pipe(Text, v.maxLength(WEEKLY_PLAN_MAX)),
			log: v.optional(v.pipe(Text, v.maxLength(LOG_ENTRY_MAX))),
			summary: v.pipe(Text, v.maxLength(MEETING_SUMMARY_MAX)),
			directives: v.optional(
				v.array(
					v.object({
						// A handle, such as "data", as the roster in the prompt gives it.
						to: v.picklist(crewKeys.map(handleOf)),
						text: v.pipe(Text, v.maxLength(2000)),
					})
				),
				[]
			),
		}),
		durable: true,
		async run({ data, step }) {
			assertBlocks(data.plan, 'saved')
			if (data.log) assertBlocks(data.log, 'saved')
			const closed = await step.do('close', async () =>
				(await roomFor()).closeMeeting({
					agent: COACH,
					run,
					plan: data.plan,
					log: data.log ?? null,
					summary: data.summary.replace(/\s+/g, ' '),
					directives: data.directives.flatMap((directive) => {
						const to = resolveHandle(directive.to)
						return to ? [{ to, text: directive.text }] : []
					}),
				})
			)
			if (!closed.ok) return closed.error
			await step.do('wake', () =>
				wake(closed.wakes, displayName(COACH)).then(() => true)
			)
			return `The meeting is closed: [the weekly plan](${closed.plan})${closed.log ? ` and [the attention log](${closed.log})` : ''} are saved, and the Ready Room has a line that links them${closed.wakes.length ? ', with the directives' : ''}. Every crew member reads the plan from their next run. Tell the admin; they close the thread.`
		},
	})

	return [writeBrief, startMeeting, closeMeeting]
}

// The science officer's playbook: the metrics the admin likes in each
// domain, and how they like charts drawn. It keeps the playbook itself; the
// admin can delete entries.
export function scienceOfficerTools(run: RunKey) {
	const notePlaybook = defineTool({
		name: 'note_playbook',
		description:
			'Add to your playbook. "metric": a metric the admin likes for a domain, such as retention (day-7 returners over signups) or library health. "chart": how they like charts, such as "line charts for anything over time; no pie charts". Note what their reactions tell you, and check the playbook before you choose metrics or draw.',
		input: v.object({
			kind: v.picklist(['metric', 'chart']),
			domain: v.optional(v.pipe(Text, v.maxLength(40))),
			text: v.pipe(Text, v.maxLength(300)),
		}),
		async run({ data }) {
			const id = await (
				await roomFor()
			).remember(
				'command-2',
				data.text,
				{ kind: data.kind, domain: data.domain ?? null },
				run
			)
			return { output: { id } }
		},
	})
	return [notePlaybook]
}
