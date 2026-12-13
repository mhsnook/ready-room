import { describe, expect, it } from 'vitest'
import {
	crew,
	crewNames,
	displayName,
	endsWithEllipsis,
	everyoneTo,
	fixedRouting,
	handleOf,
	mentionedCrew,
	mentionsEveryone,
	routeTo,
	type CrewKey,
} from '../../shared/crew'
import { clefRequest, readClefReply, withOutcome } from './clef'

describe('the fixed CLEF rules', () => {
	it.each(['more coming...', 'more coming…', 'more coming...  '])(
		'treats %j as stacked',
		(text) => expect(endsWithEllipsis(text)).toBe(true)
	)

	it('does not stack an ellipsis in the middle', () => {
		expect(endsWithEllipsis('well... ok')).toBe(false)
	})

	it('finds crew mentions by name, in roster order, ignoring case and strangers', () => {
		const learnership = handleOf('learnership-1').toUpperCase()
		expect(
			mentionedCrew(`@${learnership} and @${handleOf('command-2')}, ask @em`)
		).toEqual(['command-2', 'learnership-1'])
	})

	it('reads a seat key as its agent', () => {
		expect(mentionedCrew('over to @product-1.')).toEqual(['product-1'])
	})

	it('reads a name, its handle, and a possessive', () => {
		expect(mentionedCrew(`ask @${crew['product-1'].name}`)).toEqual([
			'product-1',
		])
		expect(mentionedCrew(`ask @${handleOf('product-1')}`)).toEqual([
			'product-1',
		])
		expect(
			mentionedCrew(
				`@${handleOf('product-2')}'s view, and @${handleOf('library-1')}’s`
			)
		).toEqual(['product-2', 'library-1'])
	})

	it.each(['@channel', '@crew', '@everyone', '@all', '@All:', "@everyone's"])(
		'reads %j as a message to everyone',
		(handle) => {
			expect(mentionsEveryone(`${handle} what is next?`)).toBe(true)
			expect(fixedRouting(`${handle} what is next?`)).toBeNull()
		}
	)

	it.each(['hey everyone', 'sam@all.io', '@allison', '@all-hands', 'crew'])(
		'does not read %j as an @everyone',
		(text) => expect(mentionsEveryone(text)).toBe(false)
	)

	it('leaves the agents of an @everyone to CLEF, even beside a name', () => {
		expect(fixedRouting(`@everyone and @${handleOf('command-2')}`)).toBeNull()
	})

	it('stacks an @everyone that ends in an ellipsis', () => {
		expect(fixedRouting('@everyone more coming...')?.kind).toBe('stack')
	})

	it('does not read the domain of an email address as a mention', () => {
		expect(
			mentionedCrew(`write to sam@product.io and @${handleOf('command-2')}`)
		).toEqual(['command-2'])
	})
})

const noul = (p: number) => ({ type: 'noul', noul: p, confidence: p })
const choice = (key: string, confidence = 0.9) => ({
	type: 'choice',
	choice: key,
	confidence,
	probabilities: { [key]: confidence },
})

describe('readClefReply', () => {
	const two: Array<CrewKey> = ['command-1', 'product-1']

	it('routes to the agent Clef chooses', () => {
		expect(
			readClefReply(
				{ answers: { kind: choice('route'), agent: choice('product-1') } },
				two
			)
		).toEqual({ kind: 'route', agents: ['product-1'], by: 'model' })
	})

	it('routes to the agent Clef thinks most likely, however unsure', () => {
		expect(
			readClefReply(
				{
					answers: { kind: choice('route'), agent: choice('product-1', 0.3) },
				},
				two
			)
		).toEqual({ kind: 'route', agents: ['product-1'], by: 'model' })
	})

	it('leaves a route with no agent named in the room', () => {
		expect(readClefReply({ answers: { kind: choice('route') } }, two)).toEqual({
			kind: 'room',
			agents: [],
			by: 'model',
		})
	})

	it('routes to the only active agent without asking who', () => {
		expect(
			readClefReply({ answers: { kind: choice('route') } }, ['product-1'])
		).toEqual({ kind: 'route', agents: ['product-1'], by: 'model' })
	})

	it('never routes to an agent that is not active', () => {
		expect(
			readClefReply(
				{ answers: { kind: choice('route'), agent: choice('library-1') } },
				two
			).agents
		).toEqual([])
	})

	it('wakes each agent a message to everyone needs', () => {
		const answers = {
			kind: choice('everyone'),
			'wake.command-1': noul(0.2),
			'wake.product-1': noul(0.8),
		}
		expect(readClefReply({ answers }, two)).toEqual({
			kind: 'everyone',
			agents: ['product-1'],
			by: 'model',
		})
	})

	it('reads an @everyone as everyone, whatever the kind', () => {
		const answers = { 'wake.command-1': noul(0.9), 'wake.product-1': noul(0.1) }
		expect(readClefReply({ answers }, two, true).agents).toEqual(['command-1'])
	})

	it('leaves the message in the room for "room" and for a reply it cannot read', () => {
		for (const reply of [
			{ answers: { kind: choice('room') } },
			{ answers: {} },
			{ response: 'route' },
			null,
		]) {
			expect(readClefReply(reply, two)).toEqual({
				kind: 'room',
				agents: [],
				by: 'model',
			})
		}
	})
})

describe("CLEF's reply", () => {
	const two: Array<CrewKey> = ['command-1', 'product-1']
	const reply = {
		answers: { kind: choice('reply'), agent: choice('command-1') },
	}

	it('wakes whoever wrote last, whichever agent Clef would pick', () => {
		expect(readClefReply(reply, two, false, 'product-1')).toEqual({
			kind: 'reply',
			agents: ['product-1'],
			by: 'model',
		})
	})

	it('leaves the message in the room when nobody wrote last', () => {
		expect(readClefReply(reply, two)).toEqual({
			kind: 'room',
			agents: [],
			by: 'model',
		})
	})

	it('is a choice only when someone wrote last, and names them', () => {
		const kinds = (lastSpeaker: CrewKey | null) =>
			(
				clefRequest('clef', 'and then?', two, [], false, lastSpeaker).questions
					.kind as { criteria: Record<string, string> }
			).criteria
		expect(Object.keys(kinds(null))).toEqual(['route', 'everyone', 'room'])
		expect(Object.keys(kinds('product-1'))).toEqual([
			'reply',
			'route',
			'everyone',
			'room',
		])
		expect(kinds('product-1').reply).toContain(displayName('product-1'))
	})

	it('learns from a reply without naming who was last, only when reply is a choice', () => {
		const examples = [
			{
				text: 'sure, go on',
				routing: { kind: 'reply' as const, agents: ['command-1' as const] },
			},
			{ text: 'a note', routing: { kind: 'room' as const, agents: [] } },
		]
		expect(
			clefRequest('clef', 'ok', two, examples, false, 'product-1').state
				.admin_corrections
		).toEqual([
			{ message: 'sure, go on', decision: 'reply' },
			{ message: 'a note', decision: 'room' },
		])
		expect(
			clefRequest('clef', 'ok', two, examples).state.admin_corrections
		).toEqual([{ message: 'a note', decision: 'room' }])
	})
})

describe('withOutcome', () => {
	it("lets a streamed answer, saved after the run, replace the run's silent", () => {
		const silent = withOutcome({}, 'product-1', 'silent')
		expect(silent).toEqual({ 'product-1': 'silent' })
		expect(withOutcome(silent, 'product-1', 'posted')).toEqual({
			'product-1': 'posted',
		})
		const posted = { 'product-1': 'posted' }
		expect(withOutcome(posted, 'product-1', 'silent')).toBe(posted)
	})
})

describe('routeTo and everyoneTo', () => {
	it('wake the started agents once each, in roster order', () => {
		const named = ['product-1', 'command-2', 'product-1'] as const
		expect(everyoneTo([...named], 'model')).toEqual({
			kind: 'everyone',
			agents: ['command-2', 'product-1'],
			by: 'model',
		})
		expect(routeTo([...named], 'rule').agents).toEqual([
			'command-2',
			'product-1',
		])
	})

	it('leave a message for planned agents only in the room', () => {
		expect(everyoneTo(['library-1'], 'model')).toEqual({
			kind: 'room',
			agents: [],
			by: 'model',
		})
		expect(everyoneTo([], 'model').kind).toBe('room')
	})

	it('name agents as a list', () => {
		expect(crewNames(['command-1', 'command-2', 'product-1'])).toBe(
			`${displayName('command-1')}, ${displayName('command-2')}, and ${displayName('product-1')}`
		)
	})
})

describe('clefRequest', () => {
	// The epic layer is shared: Miles answers for the work and what depends
	// on what, Janeway for what to prioritise against the admin's time.
	it('tells Clef who answers for tracking and who for priorities', () => {
		const { criteria } = clefRequest(
			'clef',
			'which epic first?',
			['command-1', 'product-1'],
			[]
		).questions.agent as { criteria: Record<string, string> }
		expect(criteria['product-1']).toContain('What depends on what')
		expect(criteria['product-1']).toContain('half done')
		expect(criteria['product-1']).toContain('its plan of epics')
		expect(criteria['command-1']).toContain('What to prioritise')
		expect(criteria['command-1']).toContain('time and attention')
		expect(criteria['command-1']).toContain('The Roadmap')
		expect(criteria['command-1']).not.toContain('depends')
	})

	it('asks the kind, the agent, and whether each agent is needed', () => {
		const request = clefRequest(
			'clef',
			'what next?',
			['command-1', 'product-1'],
			[]
		)
		expect(request.model).toBe('clef')
		expect(Object.keys(request.questions)).toEqual([
			'kind',
			'agent',
			'wake.command-1',
			'wake.product-1',
		])
		expect(request.questions.agent).toMatchObject({
			type: 'choice',
			criteria: {
				'product-1': expect.stringContaining(
					`${displayName('product-1')}, ${crew['product-1'].title}`
				) as string,
			},
		})
	})

	it('asks only who is needed for an @everyone, and no agent with one choice', () => {
		const request = clefRequest('clef', '@all hi', ['product-1'], [], true)
		expect(Object.keys(request.questions)).toEqual(['wake.product-1'])
	})

	it('puts the message and the corrections in the state', () => {
		const request = clefRequest(
			'clef',
			'what next?',
			['product-1'],
			[
				{ text: 'note to self', routing: { kind: 'room', agents: [] } },
				{
					text: 'hey everyone, numbers?',
					routing: { kind: 'everyone', agents: ['command-2', 'product-1'] },
				},
			]
		)
		expect(request.state).toEqual({
			message: 'what next?',
			admin_corrections: [
				{ message: 'note to self', decision: 'room' },
				{
					message: 'hey everyone, numbers?',
					decision: 'everyone: command-2, product-1',
				},
			],
		})
	})
})
