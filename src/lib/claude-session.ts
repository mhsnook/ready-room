// A link that opens a new Claude Code session on the web with a prompt and a
// repository filled in. The parameters are claude.ai/code's "Pre-fill
// sessions" (code.claude.com/docs/en/web-quickstart). Nothing is sent until
// the admin presses send there.

import { safeUrl } from './refs'

const CLAUDE_CODE = 'https://claude.ai/code'

export const TITLE_MAX = 120
export const PROMPT_MAX = 2000

// encodeURIComponent throws on a lone surrogate, which a title from GitHub
// can hold and a cut through an emoji can leave. Not toWellFormed: Safari
// before 16.4 lacks it.
const LONE_SURROGATE =
	/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g

const clip = (text: string, max: number) =>
	(text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text).replace(
		LONE_SURROGATE,
		''
	)

// GitHub titles and parked items are anyone's text: one line, clipped, with
// no bidi overrides or zero-width characters to make the prompt read other
// than it is.
export const oneLine = (text: string, max: number) =>
	clip(
		text
			.replace(/\p{Cf}/gu, '')
			.replace(/[\s\p{Cc}]+/gu, ' ')
			.trim(),
		max
	)

export function claudeSessionUrl({
	prompt,
	repo,
}: {
	prompt: string
	repo?: string | null
}) {
	// encodeURIComponent, not URLSearchParams: its "+" for a space reads as a
	// literal plus to a decoder that is not a form decoder.
	const params = [`prompt=${encodeURIComponent(clip(prompt, PROMPT_MAX))}`]
	if (repo) params.push(`repositories=${encodeURIComponent(repo)}`)
	return `${CLAUDE_CODE}?${params.join('&')}`
}

export const issuePrompt = ({
	repo,
	number,
	title,
	url,
}: {
	repo: string
	number: number
	title: string
	url: string
}) =>
	`Please address ${repo}#${number}: ${oneLine(title, TITLE_MAX)} (${safeUrl(url) ?? `https://github.com/${repo}/issues/${number}`})`

export const parkedPrompt = ({
	repo,
	number,
	prUrl,
	text,
}: {
	repo: string
	number: number
	prUrl: string
	text: string
}) =>
	`Please address an item left unchecked on ${repo}#${number} (${safeUrl(prUrl) ?? `https://github.com/${repo}/pull/${number}`}): ${oneLine(text, 500)}`

// A filed card's brief, with the issue's link first so a clip keeps it.
export const filedPrompt = (url: string, brief: Array<string | null>) =>
	[`Please address ${url}`, ...brief].filter(Boolean).join('\n\n')
