import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'node_modules/**',
      'backend/node_modules/**',
      'mnt/**',
      'database/**',
      // Stale, unused duplicate of backend/routes & middleware living at repo root
      // (see CLAUDE.md "Repo layout notes") — not live code, not maintained.
      'appliances.js',
      'auth.js',
      'customers.js',
      'db.js',
      'errorHandler.js',
      'inventory.js',
      'invoices.js',
      'notFound.js',
      'payments.js',
      'reports.js',
      'server.js',
      'settings.js',
      'technicians.js',
      'workOrders.js',
    ],
  },
  js.configs.recommended,
  {
    files: ['backend/**/*.js', 'backend/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['frontend/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        ...globals.browser,
      },
    },
  },
  {
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', args: 'after-used' }],
    },
  },
];
