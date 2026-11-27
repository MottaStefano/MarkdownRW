import { defineConfig } from 'vitest/config'

// Stress tests (slow, optional): `npm run test:stress`
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/stress/**/*.stress.js'],
    testTimeout: 3600000,
    hookTimeout: 3600000,
  },
})
