import { defineTool } from '@flue/runtime'
import * as v from 'valibot'
import type { CrewKey } from '../../shared/crew'
import type { RunKey } from '../../worker/crew/runs'
import {
	HANDBOOK_NAME_MAX,
	HANDBOOK_PASSAGE_MAX,
	HANDBOOK_WHY_MAX,
} from '../../shared/handbook'
import { roomFor } from '../crew'
import { cardsHere, Text } from './posting'

// Every agent reads the handbook with read_document; only the admin writes
// it, so an agent's change is a suggestion on a card.
export function handbookTools(agent: CrewKey, run: RunKey) {
	const suggestHandbookChange = defineTool({
		name: 'suggest_handbook_change',
		description: `Suggest a change to one of the handbook's documents, which your <crew-context> lists under "Handbook". It arrives as a card ${cardsHere(run)}. \`passage\` is the text as you would have it: a new or rewritten passage, quoting enough around it to place it. \`why\` is one or two sentences on what you saw that it would fix. If the admin keeps it, they apply it themselves; the document does not change until they do, so go on following the current text.`,
		input: v.object({
			document: v.union([
				v.pipe(v.number(), v.integer()),
				v.pipe(Text, v.maxLength(HANDBOOK_NAME_MAX)),
			]),
			passage: v.pipe(Text, v.maxLength(HANDBOOK_PASSAGE_MAX)),
			why: v.pipe(Text, v.maxLength(HANDBOOK_WHY_MAX)),
		}),
		durable: true,
		async run({ data, step }) {
			const suggested = await step.do('suggest', async () =>
				(await roomFor()).suggestHandbookChange({ agent, run, ...data })
			)
			if (!suggested.ok) throw new Error(suggested.error)
			return { output: { messageId: suggested.messageId } }
		},
	})
	return [suggestHandbookChange]
}
