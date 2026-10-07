import js from '@eslint/js'
import globals from 'globals'
import { defineConfig, globalIgnores } from 'eslint/config'

// Las reglas de tamaño y complejidad son avisos, no errores: un archivo largo
// es una señal para evaluar si mezcla responsabilidades (ver "Arquitectura" en
// AGENTS.md), no una violación automática.
export default defineConfig([
  globalIgnores(['node_modules', 'coverage', 'storage', 'logs']),
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      // Sin chequear argumentos: Express identifica los error handlers por aridad (err, req, res, next).
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'max-lines': ['warn', { max: 700, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 120, skipBlankLines: true, skipComments: true }],
      complexity: ['warn', 20],
      'max-depth': ['warn', 4],
    },
  },
  {
    files: ['src/__tests__/**/*.js', '**/*.test.js'],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off' },
  },
  {
    // Migraciones, seeders y config de sequelize-cli son CommonJS
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
])
