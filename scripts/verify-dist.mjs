#!/usr/bin/env node
// Postbuild guard: assert every file the package.json `exports` map points at
// actually exists and is non-empty in `dist` after a build.
//
// Why this exists: tsup's DTS step runs every entry through a single shared
// declaration-emit pass. Under CI it can silently skip emitting one entry's
// `.d.ts` while still printing "DTS Build success", producing a tarball whose
// exports map references a declaration file that does not exist. That is
// exactly what shipped in 1.1.8 (dist/plugins/user-test.d.ts was missing), and
// it broke every consumer that imports `@usero/sdk/plugins/user-test` with
// TS7016 "Could not find a declaration file". The build "succeeding" while the
// published exports map points at a non-existent file is the real bug. This
// script fails the build loudly the moment any declared target is missing, so
// a broken artifact can never reach npm.
// 1.7.0 traced the dropped .d.ts to tsup's `clean` racing the other configs; `npm run build` now empties dist first.
//
// Runs as the last step of `npm run build`. Its one dependency is esbuild, to measure sizes minified.

import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { transform } from 'esbuild'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')
const pkgPath = resolve(repoRoot, 'package.json')
// Sizes of the last release, for the per-change delta. Refresh with --write-baseline when cutting a release.
const baselinePath = resolve(__dirname, 'size-baseline.json')

// Byte budgets for the gzipped, esbuild-minified build: what a customer's bundler ships. An entry's size is the entry file
// plus every chunk it imports statically, i.e. what a consumer downloads up front. `lazy rrweb` and `lazy user-test` are
// the chunks loaded on demand. Re-based 2026-12-08 from the unminified budgets, each keeping its relative headroom. Raising a budget needs
// Will's OK (docs/PERFORMANCE.md).
const GZIP_BUDGETS = {
	'./dist/board.cjs': 408,
	'./dist/board.js': 391,
	'./dist/headless.cjs': 4299,
	'./dist/headless.js': 3907,
	'./dist/headless/react.cjs': 4731,
	'./dist/headless/react.js': 4349,
	'./dist/plugins/session-replay.cjs': 10374,
	'./dist/plugins/session-replay.js': 9504,
	// Only the gate since 2026-12-09; the recorder and its UI are `lazy user-test`, loaded when a test is running.
	'./dist/plugins/user-test.cjs': 1510,
	'./dist/plugins/user-test.js': 1340,
	// The survey gate, on every page of a site that asks. Will OKed about 0.5 KB (2026-12-10).
	'./dist/plugins/survey.cjs': 560,
	'./dist/plugins/survey.js': 520,
	'./dist/react.cjs': 11621,
	'./dist/react.js': 11203,
	'./dist/replay.cjs': 10376,
	'./dist/replay.js': 9507,
	'./dist/replay/react.cjs': 10293,
	'./dist/replay/react.js': 9496,
	// Server-only Shopify webhook helpers (1.9.0), new entry, never in a browser bundle.
	'./dist/shopify.cjs': 1400,
	'./dist/shopify.js': 1300,
	'./dist/usero.iife.js': 10859,
	'./dist/vanilla.cjs': 11082,
	'./dist/vanilla.js': 10683,
	'lazy rrweb (.js)': 85901,
	'lazy rrweb (.cjs)': 90553,
	// The survey popup, only when a question shows. Will OKed 2.6 KB for the keyboard, bar and retry work (2026-12-15).
	'lazy survey (.js)': 2600,
	'lazy survey (.cjs)': 2620,
	// The recorder, upload queue and UI, including the 2026-12-09 Pip test fixes (+2.1 KB), the start dialog
	// (+1.1 KB) and the 1.10.1 one-recorder-per-session lease and chunk recorder ids (+0.9 KB, Will OKed 2026-12-16).
	'lazy user-test (.js)': 23000,
	'lazy user-test (.cjs)': 24200,
}

// Static local imports only: `from './x.js'` and `require('./x.cjs')`. The
// lazy rrweb chunk is a multi-line `import(` and is deliberately not followed.
const STATIC_IMPORT_RE = /(?:\bfrom\s*|\brequire\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g

async function staticClosure(absPath, seen = new Set()) {
	if (seen.has(absPath)) return seen
	seen.add(absPath)
	const source = await readFile(absPath, 'utf8')
	for (const match of source.matchAll(STATIC_IMPORT_RE)) {
		await staticClosure(resolve(dirname(absPath), match[1]), seen)
	}
	return seen
}

// Gzip of the esbuild-minified file, in memory: what a customer's bundler ships. The published dist stays unminified.
async function gzippedSize(paths) {
	let total = 0
	for (const p of paths) {
		const { code } = await transform(await readFile(p, 'utf8'), { minify: true, loader: 'js' })
		total += gzipSync(code, { level: 9 }).byteLength
	}
	return total
}

// Returns { label: gzippedBytes } for every JS entry in the exports map plus the lazy rrweb and user-test chunks.
async function measureBundles(jsTargets) {
	const sizes = {}
	for (const rel of [...jsTargets].sort()) {
		sizes[rel] = await gzippedSize(await staticClosure(resolve(repoRoot, rel)))
	}
	for (const file of await readdir(resolve(repoRoot, 'dist'))) {
		const lazy = /^rrweb-[\w-]+\.(js|cjs)$/.exec(file)
		if (lazy) sizes[`lazy rrweb (.${lazy[1]})`] = await gzippedSize([resolve(repoRoot, 'dist', file)])
	}
	for (const ext of ['js', 'cjs'])
		for (const name of ['survey', 'user-test']) sizes[`lazy ${name} (.${ext})`] = await gzippedSize(await lazyClosure(`dist/plugins/${name}.${ext}`))
	return sizes
}

const DYNAMIC_IMPORT_RE = /\bimport\(\s*(?:\/\*[^*]*\*\/\s*)?['"](\.{1,2}\/[^'"]+)['"]\s*\)/g

// What an entry's dynamic imports add on top of its static closure: the user-test recorder, loaded only during a test.
async function lazyClosure(rel) {
	const entry = resolve(repoRoot, rel)
	const upfront = await staticClosure(entry)
	const lazy = new Set()
	for (const match of (await readFile(entry, 'utf8')).matchAll(DYNAMIC_IMPORT_RE)) {
		await staticClosure(resolve(dirname(entry), match[1]), lazy)
	}
	return [...lazy].filter(p => !upfront.has(p))
}

/**
 * Recursively collect every string leaf inside the `exports` map. Subpaths map
 * to condition objects ({ types, import, require }) whose leaves are relative
 * file paths; some entries (e.g. "./package.json") are a bare string.
 * @param {unknown} node
 * @param {string[]} out
 */
function collectTargets(node, out) {
	if (typeof node === 'string') {
		out.push(node)
		return
	}
	if (node && typeof node === 'object') {
		for (const value of Object.values(node)) collectTargets(value, out)
	}
}

async function main() {
	const pkg = JSON.parse(await readFile(pkgPath, 'utf8'))

	const targets = new Set()

	// Every leaf path referenced by the exports map.
	const exportLeaves = []
	collectTargets(pkg.exports ?? {}, exportLeaves)
	for (const leaf of exportLeaves) targets.add(leaf)

	// Top-level entry points too (main/module/types/unpkg/jsdelivr).
	for (const key of ['main', 'module', 'types', 'unpkg', 'jsdelivr']) {
		if (typeof pkg[key] === 'string') targets.add(pkg[key])
	}

	const missing = []
	const empty = []

	for (const rel of targets) {
		// package.json itself is always present and is not a build artifact.
		if (rel === './package.json') continue
		const abs = resolve(repoRoot, rel)
		try {
			const info = await stat(abs)
			if (!info.isFile() || info.size === 0) empty.push(rel)
		} catch {
			missing.push(rel)
		}
	}

	if (missing.length === 0 && empty.length === 0) {
		console.log(
			`verify-dist: OK, all ${targets.size} declared package entry points exist and are non-empty.`,
		)
		const sizes = await measureBundles([...targets].filter(t => /\.(c?js)$/.test(t)))
		if (process.argv.includes('--write-baseline')) {
			await writeFile(baselinePath, `${JSON.stringify({ version: pkg.version, sizes }, null, '\t')}\n`)
			console.log(`verify-dist: wrote size baseline for ${pkg.version}`)
		}
		checkBudgets(sizes, await readBaseline())
		return
	}

	console.error('verify-dist: FAILED. The build produced an incomplete dist.')
	if (missing.length > 0) {
		console.error('\nMissing files (declared in package.json but absent from dist):')
		for (const f of missing) console.error(`  - ${f}`)
	}
	if (empty.length > 0) {
		console.error('\nEmpty files (declared in package.json but zero bytes in dist):')
		for (const f of empty) console.error(`  - ${f}`)
	}
	console.error(
		'\nThis usually means a tsup DTS-emit step silently dropped a declaration.',
	)
	console.error('Re-run `npm run build`. Do NOT publish until this passes.')
	process.exit(1)
}

async function readBaseline() {
	try {
		const parsed = JSON.parse(await readFile(baselinePath, 'utf8'))
		return parsed && typeof parsed.version === 'string' && parsed.sizes ? parsed : null
	} catch {
		return null
	}
}

const signed = n => (n > 0 ? `+${n}` : String(n))

function checkBudgets(sizes, baseline) {
	const over = []
	const unbudgeted = []
	const deltaLabel = baseline ? `vs ${baseline.version}` : 'vs last release'
	for (const [label, bytes] of Object.entries(sizes)) {
		const budget = GZIP_BUDGETS[label]
		if (budget === undefined) unbudgeted.push(label)
		else if (bytes > budget) over.push(label)
		const status = budget === undefined ? 'NO BUDGET' : bytes > budget ? 'OVER' : 'ok'
		const headroom = budget === undefined ? '' : `headroom ${String(budget - bytes).padStart(6)}`
		const before = baseline?.sizes?.[label]
		const delta = typeof before === 'number' ? `${deltaLabel} ${signed(bytes - before).padStart(6)}` : `${deltaLabel}    new`
		console.log(
			`  ${label.padEnd(38)} ${String(bytes).padStart(7)} B min+gz  budget ${String(budget ?? '-').padStart(6)}  ${headroom}  ${delta}  ${status}`,
		)
	}
	if (over.length === 0 && unbudgeted.length === 0) {
		console.log('verify-dist: OK, every entry is within its minified gzip size budget.')
		return
	}
	if (over.length > 0) console.error(`verify-dist: FAILED. Over the minified gzip size budget: ${over.join(', ')}`)
	if (unbudgeted.length > 0) console.error(`verify-dist: FAILED. No size budget for: ${unbudgeted.join(', ')}`)
	console.error('Shrink the bundle, or get Will to OK a higher budget in GZIP_BUDGETS (docs/PERFORMANCE.md).')
	process.exit(1)
}

main().catch(err => {
	console.error('verify-dist: crashed:', err)
	process.exit(1)
})
