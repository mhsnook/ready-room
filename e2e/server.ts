import { spawn, type ChildProcess } from 'node:child_process'
import { createWriteStream, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ORIGIN, PORT } from './crew'

// Starts the dev server with the scripted model and a crew room of its own,
// and stops it after the last file.
export default async function setup() {
	if (await answers()) {
		throw new Error(`Something already answers on ${ORIGIN}; stop it first`)
	}
	const state = mkdtempSync(join(tmpdir(), 'crew-e2e-'))
	const log = join(state, 'dev.log')
	let server: ChildProcess | null = null
	// Vite's first start in a fresh checkout can reload while it optimizes
	// dependencies, and exit; a second start finds them optimized.
	for (let attempt = 1; attempt <= 3 && !server; attempt++) {
		const started = start(state, log)
		if (await ready(started)) server = started
		else await stop(started)
	}
	if (!server) {
		throw new Error(
			`The dev server did not start:\n${readFileSync(log, 'utf8').slice(-4000)}`
		)
	}
	return async () => {
		await stop(server)
		rmSync(state, { recursive: true, force: true })
	}
}

function start(state: string, log: string) {
	const out = createWriteStream(log)
	const child = spawn('pnpm', ['dev', '--port', String(PORT)], {
		env: {
			// Under VITEST, vite.config.ts leaves out the Worker.
			...Object.fromEntries(
				Object.entries(process.env).filter(
					([name]) => !name.startsWith('VITEST') && name !== 'NODE_ENV'
				)
			),
			CREW_FAUX_MODEL: 'on',
			CREW_STATE_DIR: join(state, 'wrangler'),
			ADMIN_REMOTE_BINDINGS: 'false',
			CI: '1',
		},
		detached: true,
		stdio: ['ignore', 'pipe', 'pipe'],
	})
	child.stdout?.pipe(out)
	child.stderr?.pipe(out)
	child.once('error', (error) => {
		out.write(`Could not start the dev server: ${String(error)}\n`)
	})
	return child
}

// Polled one at a time, since the server comes up in its own time.
async function ready(child: ChildProcess) {
	const until = Date.now() + 120_000
	while (isRunning(child) && Date.now() < until) {
		if (await answers()) return true
		await new Promise((resolve) => setTimeout(resolve, 1000))
	}
	return false
}

const answers = () =>
	fetch(`${ORIGIN}/api/crew/room`)
		.then(
			(response) => response.headers.get('content-type') === 'application/json'
		)
		.catch(() => false)

// A child that could not be spawned has no pid and never exits.
const isRunning = (child: ChildProcess) =>
	child.pid !== undefined && child.exitCode === null && !child.signalCode

// pnpm, vite and workerd are one process group. Waits for it to exit, so
// workerd is done writing before its state is removed.
async function stop(child: ChildProcess) {
	if (!child.pid || !isRunning(child)) return
	const exited = new Promise((resolve) => child.once('exit', resolve))
	try {
		process.kill(-child.pid, 'SIGTERM')
	} catch {
		return
	}
	await Promise.race([
		exited,
		new Promise((resolve) => setTimeout(resolve, 10_000)),
	])
}
