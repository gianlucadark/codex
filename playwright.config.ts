import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke tests for the codex. They run against the built site served by
 * `astro preview`, so build first (`npm run build`) — the CI workflow does this.
 *
 * Scroll-reveal elements start hidden and are revealed by GSAP when scrolled
 * into view, so tests that assert on deep content scroll it in first.
 */
export default defineConfig({
	testDir: './tests',
	fullyParallel: true,
	// Two WebGL pages at a time: an integrated GPU cannot drive more, and starved scenes fail for no reason.
	// CI has no GPU at all: the same drawing runs on the CPU, one page at a time and much slower.
	workers: process.env.CI ? 1 : 2,
	timeout: process.env.CI ? 300_000 : 60_000,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? [['github'], ['list']] : 'list',
	use: {
		baseURL: 'http://localhost:4329',
		trace: 'on-first-retry',
		// Exercise the native GPU on Windows; software ANGLE can stall large
		// WebGL screenshots even when the interactive browser is smooth.
		launchOptions: process.platform === 'win32' ? { args: ['--use-angle=d3d11'] } : {},
	},
	projects: [
		{
			name: 'chromium',
			// On CI the CPU draws: a quarter of the pixels, with the same layout.
			use: { ...devices['Desktop Chrome'], deviceScaleFactor: process.env.CI ? 0.5 : 1 },
		},
	],
	// Dedicated port + no reuse so the run always hits the built preview, never a
	// stray `astro dev` server (whose images are unoptimised /@fs/ paths).
	webServer: {
		command: 'node ./node_modules/astro/bin/astro.mjs preview --port 4329',
		url: 'http://localhost:4329',
		reuseExistingServer: false,
		timeout: 120_000,
	},
});
