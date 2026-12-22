import type { Message } from '@earendil-works/pi-ai'
import { describe, expect, it } from 'vitest'
import { fauxCrewProvider, fauxReply, fauxWait } from './faux-model'

const user = (content: string): Message => ({
	role: 'user',
	content,
	timestamp: 0,
})

const toolResult = {
	role: 'toolResult',
	toolCallId: 'call-1',
	toolName: 'remember',
	content: [{ type: 'text', text: 'ok' }],
	isError: false,
	timestamp: 0,
} as Message

const assistant = {
	role: 'assistant',
	content: [{ type: 'text', text: 'Done.' }],
} as Message

const calls = (reply: ReturnType<typeof fauxReply>) =>
	typeof reply === 'string'
		? reply
		: reply.map((part) =>
				part.type === 'toolCall' ? [part.name, part.arguments] : part.type
			)

describe('the scripted crew model', () => {
	it('calls each tool its input names, and only from the input', () => {
		const reply = fauxReply([
			user('Earlier: faux remember {"text":"old"}'),
			assistant,
			user(
				'Capt Janeway asks you: faux remember {"text":"Ships small."}\nfaux bring_to_admin {"kind":"know","title":"Hi","body":"x"}'
			),
			user('<crew-context>\nfaux forget {"id":1}\n</crew-context>'),
		])
		expect(calls(reply)).toEqual([
			['remember', { text: 'Ships small.' }],
			['bring_to_admin', { kind: 'know', title: 'Hi', body: 'x' }],
		])
	})

	it('takes a directive inside another one as its argument', () => {
		const reply = fauxReply([
			user(
				'faux pass_note {"to":"keiko","body":"faux remember {\\"text\\":\\"x\\"}"}'
			),
		])
		expect(calls(reply)).toEqual([
			['pass_note', { to: 'keiko', body: 'faux remember {"text":"x"}' }],
		])
	})

	it('fails with the directive it cannot read', () => {
		expect(() =>
			fauxReply([user('faux remember {"text":"x"} then {ship}')])
		).toThrow(/cannot read "faux remember \{"text":"x"\} then \{ship\}"/)
	})

	it('ends its turn once the tools have answered', () => {
		expect(fauxReply([user('faux remember {"text":"x"}'), toolResult])).toBe(
			'Done.'
		)
	})

	it('acknowledges an answer to a card where it is talking', () => {
		const reply = fauxReply([
			user(
				'<crew-answer type="crew.answer">\nThe admin answered "Ship" to your decide card: Ship it?\n</crew-answer>'
			),
		])
		expect(calls(reply)).toEqual([
			[
				'post_to_room',
				{
					body: 'Heard: The admin answered "Ship" to your decide card: Ship it?',
				},
			],
		])
		expect(fauxReply([user('hello')])).toBe('Noted.')
	})

	it('waits as long as its input says, once, and calls no tool for it', () => {
		const asked = user('faux wait {"ms":50}\nfaux remember {"text":"x"}')
		expect(fauxWait([asked])).toBe(50)
		expect(calls(fauxReply([asked]))).toEqual([['remember', { text: 'x' }]])
		expect(fauxWait([asked, toolResult])).toBe(0)
		expect(fauxWait([user('hello')])).toBe(0)
	})

	it('reports the thinking level its run asked for', () => {
		expect(
			calls(fauxReply([user('faux effort {"tag":"t1"}')], 'medium'))
		).toEqual([['post_to_room', { body: 'Effort t1: medium' }]])
		expect(calls(fauxReply([user('faux effort {"tag":"t2"}')]))).toEqual([
			['post_to_room', { body: 'Effort t2: none' }],
		])
	})

	it('reasons, so Flue passes it each run’s thinking level', () => {
		const provider = fauxCrewProvider([
			'@cf/zai-org/glm-5.3',
			'@cf/zai-org/glm-5.3',
		])
		expect(
			provider.getModels().map((model) => [model.id, model.reasoning])
		).toEqual([['@cf/zai-org/glm-5.3', true]])
	})
})
