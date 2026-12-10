// ESLint: `npm run lint`. Ana süreç (Node + Electron) ve pencere sayfaları (tarayıcı, sandbox) ayrı ortam.
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/', 'dist/', 'ui/arena.js', 'tools/arena/pixelfx/', 'docs/app/', 'ui/nectar/', 'nectar/'] }, // arena.js derlenmiş çıktı (kaynağı tools/arena/arena.js)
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
    // Dövüş arenası kaynağı: ES modülü, esbuild ile ui/arena.js'e derlenir.
    files: ['tools/arena/*.js', 'tools/arena/*.mjs'],
    languageOptions: { sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['ui/**/*.js', 'docs/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
  },
];
