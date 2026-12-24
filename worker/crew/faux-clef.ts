// A stand-in for Cloudflare's Clef, for the end-to-end tests on the dev
// server with the scripted model (CREW_FAUX_MODEL; never set in
// production). A line `clef <kind> [agent ...]` in the message is Clef's
// answer, in the shape Clef returns, so readClefReply reads it as it reads
// Clef's. A message with none gets no answers, which leaves it in the room.
// A line `clef wait <ms>` makes Clef take that long, and `clef fail` makes it
// fail.
const DIRECTIVE = /^clef (reply|route|everyone|room)((?: [\w-]+)*)\s*$/m

const WAIT = /^clef wait (\d+)\s*$/m
const FAIL = /^clef fail\s*$/m

const choice = (value: string) => ({
	type: 'choice',
	choice: value,
	confidence: 1,
})

export async function fauxClefReply(text: string) {
	const ms = Number(WAIT.exec(text)?.[1] ?? 0)
	if (ms) await new Promise((resolve) => setTimeout(resolve, ms))
	if (FAIL.test(text)) throw new Error('The scripted Clef was told to fail')
	const [, kind, names = ''] = DIRECTIVE.exec(text) ?? []
	if (!kind) return { answers: {} }
	const agents = names.split(' ').filter(Boolean)
	return {
		answers: {
			kind: choice(kind),
			...(agents[0] ? { agent: choice(agents[0]) } : {}),
			...Object.fromEntries(
				agents.map((agent) => [`wake.${agent}`, { type: 'noul', noul: 1 }])
			),
		},
	}
}
