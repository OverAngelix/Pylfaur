import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'sim', include: ['tests/sim/**/*.test.ts'], environment: 'node' } },
      { test: { name: 'server', include: ['tests/server/**/*.test.ts'], environment: 'node', execArgv: ['--disable-warning=ExperimentalWarning'] } },
      { test: { name: 'client', include: ['tests/client/**/*.test.ts'], environment: 'jsdom' } },
    ],
  },
})
