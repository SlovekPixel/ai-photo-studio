import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/coverage/',
    '**/.turbo/',
    '.yarn/',
    // генерируется плагином generouted
    'apps/frontend/src/router/router.ts',
  ]),

  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  {
    files: ['apps/backend/**/*.ts'],
    languageOptions: {
      globals: globals.node,
      // consistent-type-imports не трогает файлы с декораторами: импорт типа в конструкторе нужен Nest DI в рантайме
      parserOptions: { emitDecoratorMetadata: true, experimentalDecorators: true },
    },
  },

  {
    files: ['apps/frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      // generouted: файлы роутов экспортируют Loader/Catch/Pending/Handle рядом с компонентом
      'react-refresh/only-export-components': [
        'warn',
        { allowExportNames: ['Loader', 'Action', 'Catch', 'Pending', 'Handle'] },
      ],
    },
  },

  {
    files: ['**/*.config.{js,ts}', 'deploy/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },

  prettierRecommended,
);
