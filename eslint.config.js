import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import { flatConfigs as importX } from 'eslint-plugin-import-x'
import neostandard from 'neostandard'
import tseslint from 'typescript-eslint'

export default [
  { ignores: ['lib'] },
  ...neostandard({ ts: true }),
  ...tseslint.configs.recommended,
  importX.recommended,
  importX.typescript,
  {
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver()]
    },
    rules: {
      'import-x/no-named-as-default': 'off',
      'import-x/no-named-as-default-member': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      'no-useless-constructor': 'off',
      '@typescript-eslint/no-useless-constructor': 'error',
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: ['block-like', 'break', 'case', 'class', 'const', 'continue', 'default', 'directive', 'do', 'import', 'export', 'expression', 'for', 'function', 'if', 'iife', 'let', 'multiline-block-like', 'multiline-const', 'multiline-expression', 'multiline-let', 'return', 'throw', 'try', 'while'], next: '*' },
        { blankLine: 'any', prev: ['import', 'export', 'expression', 'const', 'let'], next: ['import', 'export', 'expression', 'const', 'let'] }
      ],
      'import-x/order': [
        'error',
        {
          groups: [
            ['type'],
            'builtin',
            'external',
            'internal',
            ['parent', 'sibling', 'index']
          ],
          'newlines-between': 'always',
          pathGroupsExcludedImportTypes: ['type'],
          distinctGroup: false,
          warnOnUnassignedImports: true,
          pathGroups: [
            { pattern: 'node:**', group: 'builtin', position: 'before' }
          ],
          alphabetize: { order: 'asc', caseInsensitive: true }
        }
      ]
    }
  }
]
