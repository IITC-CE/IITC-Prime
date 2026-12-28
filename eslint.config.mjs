// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import vue from 'eslint-plugin-vue';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Layers with complete types; keep in step with tsconfig.logic.json, which leaves out app.ts
// because it imports the components
const typedLayers = [
  'app/store/**',
  'app/utils/**',
  'app/app.ts',
  'app/app-trace.ts',
  'app/sentry.ts',
];

export default defineConfig(
  globalIgnores([
    '**/node_modules/',
    '**/artifacts/',
    'venv/',
    'platforms/',
    'hooks/',
    'App_Resources/',
  ]),

  js.configs.recommended,
  tseslint.configs.recommended,
  vue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
    // The preset applies these to .ts files only
    rules: tseslint.configs.eslintRecommended.rules,
  },
  prettier,

  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'none',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
          destructuredArrayIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      // Native modules are required lazily, per platform
      '@typescript-eslint/no-require-imports': 'off',
      'vue/multi-word-component-names': 'off',
      // `_private` data fields work in Vue 3, only `$` ones clash with its API
      'vue/no-reserved-keys': 'off',
    },
  },
  {
    files: ['app/**/*.{ts,vue}', 'types/**'],
    rules: {
      // Left to the type checker, which knows the native globals
      'no-undef': 'off',
    },
  },
  {
    files: typedLayers,
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
    },
  },
  {
    files: ['types/**'],
    rules: { '@typescript-eslint/triple-slash-reference': 'off' },
  },
  {
    files: ['*.{js,mjs,ts}', 'app/i18n/*.js', 'scripts/**', 'tests/**'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['tests/e2e/**'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.mocha,
        ...Object.fromEntries(['$', '$$', 'driver', 'expect'].map(name => [name, 'readonly'])),
        // Leaflet, inside functions that run in the page
        L: 'readonly',
      },
    },
  }
);
