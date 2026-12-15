import { readFile } from 'node:fs/promises'
import { transform, type Plugin } from 'esbuild'
import { defineConfig } from 'tsup'
import pkg from './package.json'

// Minifies the stylesheet template literal that follows `open` in a source file, so the
// source stays readable and the published bundle carries compact CSS.
async function minifyCssLiteral(path: string, open: string): Promise<string> {
	const source = await readFile(path, 'utf8')
	const start = source.indexOf(open)
	const end = source.indexOf('`', start + open.length)
	const raw = source.slice(start + open.length, end)
	if (start < 0 || end < 0 || raw.includes('${') || raw.includes('\\')) {
		throw new Error(`minify-widget-css: "${open}" in ${path} must start a plain template literal with no \${} or backslashes`)
	}
	const { code } = await transform(raw, { loader: 'css', minify: true })
	return source.slice(0, start) + open.slice(0, -1) + JSON.stringify(code.trim()) + source.slice(end + 1)
}

// FEEDBACK_CSS (widget), the survey popup's and the user-test recorder's stylesheets.
const minifyWidgetCss: Plugin = {
	name: 'minify-widget-css',
	setup(build) {
		build.onLoad({ filter: /src[\\/]widgetCss\.ts$/ }, async args => ({
			contents: await minifyCssLiteral(args.path, 'export const FEEDBACK_CSS = `'),
			loader: 'ts',
		}))
		build.onLoad({ filter: /src[\\/]plugins[\\/]user-test[\\/]bar-css\.ts$/ }, async args => ({
			contents: await minifyCssLiteral(args.path, 'export const BAR_CSS = `'),
			loader: 'ts',
		}))
		build.onLoad({ filter: /src[\\/]plugins[\\/]user-test[\\/]thanks-css\.ts$/ }, async args => ({
			contents: await minifyCssLiteral(args.path, 'export const THANKS_CSS = `'),
			loader: 'ts',
		}))
		build.onLoad({ filter: /src[\\/]plugins[\\/]survey[\\/]popup-css\.ts$/ }, async args => ({
			contents: await minifyCssLiteral(args.path, 'export const POPUP_CSS = `'),
			loader: 'ts',
		}))
		build.onLoad({ filter: /src[\\/]plugins[\\/]user-test[\\/]survey\.ts$/ }, async args => ({
			contents: await minifyCssLiteral(args.path, 'export const SURVEY_CSS = `'),
			loader: 'ts',
		}))
	},
}

// Four build configs:
//   1. vanilla            -> ESM + CJS + .d.ts (entry: '@usero/sdk')
//   2. react              -> ESM + CJS + .d.ts (entry: '@usero/sdk/react')
//   3. session-replay     -> ESM + CJS + .d.ts subpath chunk with rrweb
//                            bundled in (entry: '@usero/sdk/plugins/session-replay')
//   4. iife               -> single bundled file for <script> tag, exposes
//                            window.Usero
//
// React is marked external on (1), (2), (3), and (4). For the IIFE we ALSO
// mark React external because the vanilla widget never imports it. If a
// consumer drops the IIFE on a page, only the framework-free DOM widget runs.
//
// rrweb is in `dependencies`, so tsup auto-externalizes it everywhere by
// default. The base entries never import rrweb (verified via grep against
// the published dist), so they stay rrweb-free. The plugin entry uses
// `noExternal: ['rrweb']` to BUNDLE rrweb into its chunk so consumers can
// `npm install @usero/sdk` and immediately use the plugin without a second
// install step. rrweb stays lazy at runtime via dynamic `import('rrweb')`
// and esbuild code-splitting (ESM only).

export default defineConfig([
	// 1. Vanilla ESM + CJS + types
	{
		// board: boardUrl() on its own subpath ('@usero/sdk/board'). It shares this
		// config so one DTS pass emits it; a separate config raced the clean.
		// shopify: server-only webhook helpers ('@usero/sdk/shopify'), no DOM, never in the widget.
		entry: { vanilla: 'src/vanilla.ts', board: 'src/boardUrl.ts', shopify: 'src/shopify.ts' },
		format: ['esm', 'cjs'],
		dts: true,
		sourcemap: true,
		// dist is emptied by `npm run build`; tsup's clean also wipes every .d.ts
		// whenever this config's DTS worker starts, racing the other configs.
		clean: false,
		treeshake: true,
		platform: 'browser',
		target: 'es2020',
		// Vanilla must NOT pull react in. If anything imports it the build fails.
		external: ['react', 'react-dom'],
		esbuildPlugins: [minifyWidgetCss],
		outExtension: ({ format }) => ({
			js: format === 'cjs' ? '.cjs' : '.js',
		}),
	},
	// 2. React ESM + CJS + types
	{
		entry: { react: 'src/react.tsx' },
		format: ['esm', 'cjs'],
		dts: true,
		sourcemap: true,
		clean: false,
		treeshake: true,
		platform: 'browser',
		target: 'es2020',
		external: ['react', 'react-dom'],
		esbuildPlugins: [minifyWidgetCss],
		outExtension: ({ format }) => ({
			js: format === 'cjs' ? '.cjs' : '.js',
		}),
	},
	// 3. Session replay -> ESM + CJS + types. Three entries share one config
	// so esbuild code-splitting can hoist the shared implementation (and the
	// rrweb runtime) into common chunks instead of duplicating them:
	//   - replay                  -> '@usero/sdk/replay' (canonical)
	//   - plugins/session-replay  -> back-compat alias, re-exports replay
	//   - replay/react            -> useSessionReplay hook (react external)
	// All stay separate subpath exports so consumers who don't import them
	// pay zero base-bundle cost. rrweb is bundled INTO this config
	// (`noExternal: ['rrweb']`) so `npm install @usero/sdk` is the only
	// install step needed. rrweb is still lazy at runtime: the plugin uses
	// `await import('rrweb')` behind an engagement gate, and
	// `splitting: true` lets esbuild emit rrweb as a sibling chunk that only
	// downloads when the dynamic import fires (CJS doesn't support
	// splitting; shared code inlines into each .cjs file).
	{
		entry: {
			replay: 'src/replay-entry.ts',
			'plugins/session-replay': 'src/plugins/session-replay.ts',
			'replay/react': 'src/replay-react.tsx',
		},
		format: ['esm', 'cjs'],
		dts: true,
		sourcemap: true,
		clean: false,
		treeshake: true,
		splitting: true,
		platform: 'browser',
		target: 'es2020',
		external: ['react', 'react-dom'],
		esbuildPlugins: [minifyWidgetCss],
		noExternal: ['rrweb'],
		outExtension: ({ format }) => ({
			js: format === 'cjs' ? '.cjs' : '.js',
		}),
	},
	// 4. User-test audio capture plugin -> ESM + CJS + types. Native
	// MediaRecorder + small shadow-DOM UI; no heavy deps. Activates only
	// when the host URL has `?usero_test=<slug>`. Subpath export keeps the
	// base bundle untouched for consumers who don't use it.
	// Splitting puts the recorder and UI (user-test/run.ts) in a lazy chunk; the entry is only the gate.
	// survey works the same way: the entry is ask(), the popup (survey/popup.ts) is its lazy chunk.
	{
		entry: { 'plugins/user-test': 'src/plugins/user-test.ts', 'plugins/survey': 'src/plugins/survey.ts' },
		format: ['esm', 'cjs'],
		dts: true,
		sourcemap: true,
		clean: false,
		treeshake: true,
		splitting: true,
		platform: 'browser',
		target: 'es2020',
		external: ['react', 'react-dom'],
		esbuildPlugins: [minifyWidgetCss],
		outExtension: ({ format }) => ({
			js: format === 'cjs' ? '.cjs' : '.js',
		}),
	},
	// 5. Headless core -> ESM + CJS + types. The widget's submission,
	// identity, and plugin pipeline with no UI, for consumers building
	// their own feedback interface:
	//   - headless        -> '@usero/sdk/headless' (framework-free)
	//   - headless/react  -> useUseroFeedback hook (react external)
	// No rrweb here: replay stays opt-in via the consumer passing
	// sessionReplay() from '@usero/sdk/replay' into `plugins`. Splitting
	// lets the two ESM entries share the core chunk (CJS inlines).
	{
		entry: {
			headless: 'src/headless.ts',
			'headless/react': 'src/headless-react.tsx',
		},
		format: ['esm', 'cjs'],
		dts: true,
		sourcemap: true,
		clean: false,
		treeshake: true,
		splitting: true,
		platform: 'browser',
		target: 'es2020',
		external: ['react', 'react-dom'],
		esbuildPlugins: [minifyWidgetCss],
		outExtension: ({ format }) => ({
			js: format === 'cjs' ? '.cjs' : '.js',
		}),
	},
	// 6. IIFE for <script> tag (vanilla only, no react). Its sessionReplay() imports this
	// version's ESM replay build from unpkg on first use, since an IIFE cannot code-split.
	{
		entry: { 'usero.iife': 'src/iife.ts' },
		define: { __USERO_SDK_VERSION__: JSON.stringify(pkg.version) },
		format: ['iife'],
		dts: false,
		sourcemap: true,
		clean: false,
		minify: true,
		treeshake: true,
		platform: 'browser',
		target: 'es2020',
		globalName: 'Usero',
		external: ['react', 'react-dom'],
		esbuildPlugins: [minifyWidgetCss],
		outExtension: () => ({ js: '.js' }),
	},
	// 7. WordPress IIFE: the widget alone, no replay loader. WordPress.org bans remote scripts,
	// so its vendored copy must carry no unpkg URL. Built to dist-wp/, never published.
	{
		entry: { 'usero.iife': 'src/vanilla.ts' },
		outDir: 'dist-wp',
		format: ['iife'],
		dts: false,
		sourcemap: false,
		clean: false,
		minify: true,
		treeshake: true,
		platform: 'browser',
		target: 'es2020',
		globalName: 'Usero',
		external: ['react', 'react-dom'],
		esbuildPlugins: [minifyWidgetCss],
		outExtension: () => ({ js: '.js' }),
	},
])
