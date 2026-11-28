import { defineConfig } from 'vitest/config';

// base 用相对路径，方便部署到 GitHub Pages 的子路径
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2020',
    assetsInlineLimit: 8192,
  },
  server: { port: 5173, open: false },
  test: {
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts', 'src/data/**/*.ts'],
      exclude: ['src/core/types.ts'],
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: { statements: 80, lines: 80, functions: 80, branches: 75 },
    },
    environment: 'node',
  },
});
