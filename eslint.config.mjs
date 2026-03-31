// Copyright 2026 The Fuchsia Authors. All rights reserved.
// Use of this source code is governed by a BSD-style license that can be
// found in the LICENSE file.

import typescriptEslint from '@typescript-eslint/eslint-plugin';
import jsdoc from 'eslint-plugin-jsdoc';
import tsParser from '@typescript-eslint/parser';
import stylistic from '@stylistic/eslint-plugin';

export default [
  {
    ignores: ['**/out', '**/dist', '**/*.d.ts'],
  },
  {
    files: ['src/**/*.ts'],
    plugins: {
      '@typescript-eslint': typescriptEslint,
      '@jsdoc': jsdoc,
      '@stylistic': stylistic,
    },

    languageOptions: {
      parser: tsParser,
      ecmaVersion: 'latest',
      sourceType: 'module',

      parserOptions: {
        project: 'tsconfig.json',
      },
    },

    rules: {
      // Type-aware rules
      // TODO(https://fxbug.dev/497015838): Fix these linter issues and reenable.
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      // TODO(https://fxbug.dev/497015838): Fix these linter issues and reenable.
      '@typescript-eslint/require-await': 'off',
      'prefer-promise-reject-errors': 'error',

      // JSDoc
      '@jsdoc/require-jsdoc': 'warn',
      '@jsdoc/require-description': 'warn',

      // Best Practices
      curly: 'warn',
      eqeqeq: 'warn',

      // Layout & Formatting
      // TODO(https://fxbug.dev/497015838): Fix these linter issues and reenable.
      '@stylistic/indent': ['off', 2],
      '@stylistic/max-len': ['warn', {
        code: 100,
        ignoreComments: true,
        ignoreStrings: true,
      }],
      '@stylistic/quotes': ['warn', 'single'],
      '@stylistic/semi': ['warn', 'always'],
    },

    // TODO(https://fxbug.dev/497015838): Fix these linter issues and reenable.
    linterOptions: {
      reportUnusedDisableDirectives: "off",
    },
  }
];
