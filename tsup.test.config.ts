import { defineConfig } from 'tsup'

// Test-only build of src/replay.ts, src/identity.ts and the user-test plugin with their `__test__` seams, into dist-test/
// (never published).
// The published replay entries go through src/replay-entry.ts, which leaves the seams out.
export default defineConfig({
	entry: {
		replay: 'src/replay.ts',
		identity: 'src/identity.ts',
		'user-test': 'src/plugins/user-test/test-seams.ts',
		'user-test-survey': 'src/plugins/user-test/survey.ts',
		'user-test-session': 'src/plugins/user-test/session.ts',
		'user-test-ui': 'src/plugins/user-test/ui.ts',
		'user-test-card': 'src/plugins/user-test/card.ts',
		'user-test-start': 'src/plugins/user-test/start-dialog.ts',
		'user-test-placement': 'src/plugins/user-test/placement.ts',
	},
	outDir: 'dist-test',
	format: ['esm'],
	dts: false,
	sourcemap: false,
	clean: true,
	treeshake: true,
	platform: 'browser',
	target: 'es2020',
	external: ['react', 'react-dom', 'rrweb'],
})
