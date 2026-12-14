const js = require('@eslint/js');
const globals = require('globals');
const reactHooks = require('eslint-plugin-react-hooks');
const tseslint = require('typescript-eslint');

module.exports = tseslint.config(
  { ignores: ['dist/', 'release/', 'resources/', 'node_modules/'] },
  js.configs.recommended,
  {
    files: [
      'src/**/*.js',
      'scripts/**/*.js',
      'tests/**/*.js',
      'webpack.config.js',
      'eslint.config.js',
    ],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    // page.evaluate() callbacks in the smoke test run in the browser.
    files: ['scripts/smoke-packaged.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommended],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
);
