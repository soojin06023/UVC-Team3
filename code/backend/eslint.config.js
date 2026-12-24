import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // don't lint build output, generated Prisma code or plain JS files
  globalIgnores(['**/dist/', '**/src/generated/', '**/*.js']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      // allow unused parameters that start with _, like _next
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);