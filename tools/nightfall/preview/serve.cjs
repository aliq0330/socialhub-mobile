/** Bundles a preview page with the app's own code (Expo's asset module replaced by plain file paths) and serves it with the repository's files. */
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const stub = {
  name: 'stub',
  setup(b) {
    b.onResolve({ filter: /^(expo-asset|expo-file-system|react-native)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({
      contents: a.path === 'react-native' ? 'export const Platform = { OS: "web" };' : a.path === 'expo-file-system' ? 'export const Directory = null, File = null, FileMode = {}, Paths = {};' : 'export const Asset = { fromModule: (m) => ({ downloadAsync: async () => {}, localUri: m, uri: m }) };',
      loader: 'js',
    }));
    b.onLoad({ filter: /\.(glb|jpg|png|m4a|bin)$/ }, (a) => ({ contents: `module.exports = ${JSON.stringify(a.path)};`, loader: 'js' }));
  },
};
exports.bundle = async (entry) => (await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'iife', plugins: [stub], define: { __DEV__: 'true', 'process.env': '{}' } })).outputFiles[0].text;
exports.serve = (http, js) =>
  http
    .createServer((q, s) => {
      const p = decodeURIComponent(q.url.split('?')[0]);
      if (p === '/') return s.setHeader('content-type', 'text/html'), s.end('<body style="margin:0;background:#000"><script src="/app.js"></script>');
      if (p === '/app.js') return s.setHeader('content-type', 'text/javascript; charset=utf-8'), s.end(js);
      if (!fs.existsSync(p)) return (s.statusCode = 404), s.end();
      s.setHeader('content-type', { '.jpg': 'image/jpeg', '.png': 'image/png' }[path.extname(p)] ?? 'application/octet-stream');
      fs.createReadStream(p).pipe(s);
    })
    .listen(0, '127.0.0.1');
