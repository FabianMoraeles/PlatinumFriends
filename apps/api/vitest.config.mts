import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// NestJS 12 se publica como ESM y depende de los metadatos de decoradores,
// que esbuild no emite. SWC si, por eso compila los tests.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    root: '.',
    // Las pruebas de integracion usan su propia base, nunca la de desarrollo.
    // Se crea con: pnpm db:test:setup
    env: {
      TEST_DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgresql://gamecircle:gamecircle@localhost:5433/gamecircle_test?schema=public',
    },
    // Las pruebas contra Postgres comparten tablas: en serie para no pisarse.
    fileParallelism: false,
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
