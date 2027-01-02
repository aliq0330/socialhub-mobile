// ESLint flat config: Expo's recommended rules (eslint-config-expo). `npm run lint`; CI runs it on every pull request.
// Errors fail the build. The React Compiler rules of eslint-plugin-react-hooks 7 are warnings here: this app does not use the
// React Compiler, and the patterns they flag (the "latest props in a ref" pattern of the 3D views, timers in effects) are deliberate.
// rules-of-hooks stays an error. Style-only rules that would rewrite hundreds of lines for no behaviour change are off.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'public/engines/*/*.js', 'node_modules/*', 'supabase/functions/*/engine.bundle.js', 'tools/garment-studio/dist/*', 'server/*/dist/*', 'server/*/node_modules/*', 'server/*/.wrangler/**', 'server/*/.wrangler-live-*/**', 'assets/**', 'docs/**'],
  },
  {
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      '@typescript-eslint/array-type': 'off',
    },
  },
  {
    // A module of Cloudflare's runtime, not of npm.
    files: ['server/**/*.ts'],
    settings: { 'import/core-modules': ['cloudflare:workers'] },
  },
  {
    // Node scripts (verification harnesses, build tools) run outside the app.
    files: ['supabase/verification/**/*.{js,mjs}', 'tools/**/*.{js,mjs,cjs}', '*.config.js'],
    languageOptions: { globals: { Buffer: 'readonly', process: 'readonly', console: 'readonly', __dirname: 'readonly', require: 'readonly', module: 'writable' } },
  },
]);
