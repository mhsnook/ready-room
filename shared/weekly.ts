import { z } from 'zod'

// An agent's one line on where its work stands this week, which it keeps
// current with set_status_line and the weekly brief quotes with its date.
export const STATUS_LINE_MAX = 200
export const StatusLineSchema = z.object({
	text: z.string(),
	at: z.string(),
})
export type StatusLineType = z.infer<typeof StatusLineSchema>

// A brief or a pre-meeting report still waiting on the admin, oldest first,
// so dismissing the newest can offer to clear the rest.
export const WaitingBriefSchema = z.object({
	id: z.string(),
	at: z.string(),
})
export type WaitingBriefType = z.infer<typeof WaitingBriefSchema>

// The card kinds of the weekly cycle. A newer brief retires the older ones.
export const WEEKLY_CARDS = ['brief', 'report'] as const
export const isWeeklyCard = (kind: string | undefined) =>
	!!kind && (WEEKLY_CARDS as ReadonlyArray<string>).includes(kind)

// The longest text the coach writes for a brief, before the room's numbers.
export const BRIEF_BODY_MAX = 12000

// The answer the room gives a brief or a report once a newer brief exists.
export const RETIRED = { id: 'retired', label: 'A newer brief replaced this' }

// Where "the older ones" end when the admin dismisses a brief or a report:
// before the brief it belongs to, so nothing posted with the current brief
// is dismissed with it.
export const olderThan = (at: string, briefAt: string | null) =>
	briefAt && at >= briefAt ? briefAt : at
