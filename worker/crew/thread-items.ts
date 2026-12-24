import { isCrewKey } from '../../shared/crew'
import {
	itemRef,
	outcomeText,
	trimmedChoice,
	type ItemStateType,
	type OutcomeChoiceType,
} from '../../shared/item-outcomes'
import type { ProposalType } from '../../shared/rituals'

// An item a closed pull request left unchecked (docs/threads.md, "A pull
// request's items"). `step` follows spec/threads/items.spock; the room's item
// methods save what it returns, and nothing else writes an item's state,
// issue, text or proposal.

export type ItemLife = {
	id: number
	state: ItemStateType
	issue: string | null
	text: string
	proposal: ProposalType | null
}

export type ItemEvent =
	// propose_outcomes. `members`: the agents in the item's thread.
	| {
			type: 'propose'
			by: string
			members: ReadonlyArray<string>
			choice: OutcomeChoiceType
			why: string
	  }
	// draft_comment or draft_issue with the item in its `covers`. `card` is
	// the draft's message.
	| {
			type: 'draft'
			by: string
			members: ReadonlyArray<string>
			card: string
			why: string
	  }
	// The admin files that draft, and `issue` holds the item now.
	| { type: 'file'; issue: string }
	| { type: 'dismissDraft'; card: string }
	| { type: 'settle'; choice: OutcomeChoiceType }
	| { type: 'putBack' }
	| { type: 'reword'; text: string }
	// mark_parked.
	| { type: 'mark'; choice: OutcomeChoiceType }
	// The admin closes the thread, with a choice for the item when it is from
	// the wrap-up card.
	| { type: 'closeThread'; choice?: OutcomeChoiceType }

export type ItemStepped =
	| { ok: true; item: ItemLife }
	| { ok: false; status: 409; error: string }

const refuse = (error: string) => ({
	ok: false as const,
	status: 409 as const,
	error,
})

const settled = (item: ItemLife, choice: OutcomeChoiceType) => {
	const { outcome, issue, text } = trimmedChoice(choice)
	return {
		ok: true as const,
		item: {
			...item,
			state: outcome,
			issue,
			text: text ?? item.text,
			proposal: null,
		},
	}
}

const onlyTheAdmin = (item: ItemLife) =>
	refuse(
		`${itemRef(item.id)} is settled already: ${outcomeText(item)}. Only the admin changes that.`
	)

// `threadOpen`: whether the item has a follow-up thread, and it is open.
export function step(
	item: ItemLife,
	threadOpen: boolean,
	event: ItemEvent
): ItemStepped {
	switch (event.type) {
		case 'propose': {
			if (item.state === 'parked') {
				return refuse(
					`${itemRef(item.id)} is on the parked list, not waiting in a thread: change it with mark_parked.`
				)
			}
			if (item.state !== 'waiting') return onlyTheAdmin(item)
			return proposed(item, event, {
				...trimmedChoice(event.choice),
				draft: null,
			})
		}
		case 'draft':
			if (item.state === 'parked') return { ok: true, item }
			if (item.state !== 'waiting') return onlyTheAdmin(item)
			return proposed(item, event, {
				outcome: 'filed',
				issue: null,
				text: null,
				draft: event.card,
			})
		case 'file':
			// The admin may have settled it since the draft was made.
			return item.state === 'waiting' || item.state === 'parked'
				? settled(item, { outcome: 'filed', issue: event.issue })
				: { ok: true, item }
		case 'dismissDraft':
			return {
				ok: true,
				item:
					item.proposal?.draft === event.card
						? { ...item, proposal: null }
						: item,
			}
		case 'settle':
			return settled(item, event.choice)
		case 'putBack':
			if (!threadOpen) {
				return refuse(
					`The thread ${itemRef(item.id)} came from is not open: park it instead.`
				)
			}
			return { ok: true, item: { ...item, state: 'waiting', issue: null } }
		case 'reword':
			return { ok: true, item: { ...item, text: event.text } }
		case 'mark':
			if (item.state === 'waiting') {
				return refuse(
					`${itemRef(item.id)} waits in its thread for the admin to settle: propose an outcome with propose_outcomes.`
				)
			}
			if (item.state !== 'parked') return onlyTheAdmin(item)
			return settled(item, event.choice)
		case 'closeThread':
			return item.state === 'waiting'
				? settled(item, event.choice ?? { outcome: 'parked' })
				: { ok: true, item }
	}
}

function proposed(
	item: ItemLife,
	event: { by: string; members: ReadonlyArray<string>; why: string },
	proposal: Omit<ProposalType, 'by' | 'why'>
): ItemStepped {
	if (!isCrewKey(event.by) || !event.members.includes(event.by)) {
		return refuse(`You are not in the thread ${itemRef(item.id)} waits in.`)
	}
	return {
		ok: true,
		item: { ...item, proposal: { ...proposal, by: event.by, why: event.why } },
	}
}
