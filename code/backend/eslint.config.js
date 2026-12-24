import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // don't lint build output, generated Prisma code or plain JS files
  globalIgnores(['**/dist/', '**/src/generated/', '**/*.{js,mjs,cjs}']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      // allow unused names that start with _, like _next
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // report "any" without failing CI, until the team has cleaned it up
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
);