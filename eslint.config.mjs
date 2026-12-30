import js from '@eslint/js';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

export default defineConfig([
  { ignores: ['dist/'] },
  js.configs.recommended,

  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
    },
    rules: {
      'no-unused-vars': 'warn',
    },
  },

  {
    files: ['server/**/*.mjs', 'tests/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: globals.nodeBuiltin,
    },
    rules: {
      'no-unused-vars': 'warn',
    },
  },
]);
