// ESLint: `npm run lint`. Ana süreç (Node + Electron) ve pencere sayfaları (tarayıcı, sandbox) ayrı ortam.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/', 'dist/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // Playwright testlerinde sayfa içinde çalışan fonksiyonlar (waitForFunction) tarayıcı nesnelerini kullanır.
    files: ['test/e2e/**/*.js'],
    languageOptions: { globals: { ...globals.node, document: 'readonly', window: 'readonly' } },
  },
  {
    // Görsel betiği: sayfa içinde çalışan fonksiyonlar (evaluate, başlatma betiği) tarayıcı nesnelerini kullanır.
    files: ['tools/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['ui/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
  },
];
