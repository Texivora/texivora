import stylistic from '@stylistic/eslint-plugin';
import typescriptEslint from 'typescript-eslint';

/** The parts of Studio that only run on the server. */
const studioServerFiles = [
  'apps/studio/src/server/**',
  'apps/studio/src/routes/api/**',
  // Agents look for these at fixed addresses. The folder is `[.]well-known`.
  'apps/studio/src/routes/mcp.ts',
  'apps/studio/src/routes/tools/**',
  'apps/studio/src/routes/*well-known/**',
];

export default [
  {
    ignores: [
      '**/dist/**',
      '**/routeTree.gen.ts',
      '**/worker-configuration.d.ts',
      '**/.wrangler/**',
      '**/.tanstack/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  {
    files: ['**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}'],
    languageOptions: {
      parser: typescriptEslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { '@stylistic': stylistic },
    rules: {
      'prefer-template': 'error',
      curly: ['error', 'all'],
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: 'import', next: '*' },
        { blankLine: 'never', prev: 'import', next: 'import' },
        { blankLine: 'always', prev: '*', next: 'return' },
        { blankLine: 'always', prev: 'block-like', next: '*' },
        { blankLine: 'always', prev: '*', next: 'block-like' },
      ],
    },
  },
  {
    files: ['packages/kernel/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react-dom',
            'drizzle-orm',
            'drizzle-orm/*',
            'postgres',
            'cloudflare:*',
            '@texivora/backend',
            '@texivora/backend/*',
            '@texivora/database',
            '@texivora/database/*',
            '@texivora/ui',
            '@texivora/ui/*',
            '**/apps/**',
          ],
        },
      ],
    },
  },
  {
    files: ['apps/studio/src/**/*.{ts,tsx}'],
    ignores: studioServerFiles,
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'JSXOpeningElement[name.name=/^(button|input|textarea|select|label)$/]',
          message: 'Use the shared shadcn components from @texivora/ui.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@texivora/backend',
            '@texivora/backend/*',
            '@texivora/database',
            '@texivora/database/*',
            'drizzle-orm',
            'drizzle-orm/*',
            'effect',
            'effect/*',
            '**/server/backend',
          ],
        },
      ],
    },
  },
  {
    // Studio reaches data only through the backend's private entry point.
    files: studioServerFiles,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@texivora/backend/public',
            '@texivora/database',
            '@texivora/database/*',
            'drizzle-orm',
            'drizzle-orm/*',
            'effect',
            'effect/*',
          ],
        },
      ],
    },
  },
  {
    files: ['packages/backend/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react-dom',
            '@tanstack/*',
            '!@tanstack/ai',
            '!@tanstack/ai-openrouter',
            'cloudflare:*',
            '@texivora/ui',
            '@texivora/ui/*',
            '**/apps/**',
          ],
        },
      ],
    },
  },
  {
    // The public API must never reach Studio's private operations.
    files: ['packages/backend/src/public/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react-dom',
            '@tanstack/*',
            'cloudflare:*',
            '@texivora/ui',
            '@texivora/ui/*',
            '**/apps/**',
            '**/private',
            '**/private/**',
          ],
        },
      ],
    },
  },
  {
    // The sites Worker answers anyone, so it reaches the backend only through
    // the entry point made for visits.
    files: ['apps/sites/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@texivora/backend',
            '@texivora/backend/private',
            '@texivora/backend/public',
            '@texivora/database',
            '@texivora/database/*',
            '@texivora/ui',
            '@texivora/ui/*',
            '**/studio/src/**',
          ],
        },
      ],
    },
  },
  {
    files: ['apps/website/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'cloudflare:*',
            '@texivora/backend',
            '@texivora/backend/*',
            '@texivora/database',
            '@texivora/database/*',
            '@texivora/kernel',
            '@texivora/kernel/*',
            '**/studio/src/**',
          ],
        },
      ],
    },
  },
  {
    files: ['packages/ui/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@texivora/backend',
            '@texivora/backend/*',
            '@texivora/database',
            '@texivora/database/*',
            '@texivora/kernel',
            '@texivora/kernel/*',
            '**/apps/**',
          ],
        },
      ],
    },
  },
];
