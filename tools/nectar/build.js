// Nectar'ın çentik (ve ileride dock) arayüzünü derler: nectar/src (React + TypeScript, GPL-3.0, kua8/Nectar'dan) →
// ui/nectar/. Tauri API'leri nectar/shim/ ile Masa'ya bağlanır. svg?react içe aktarmaları React bileşenine çevrilir,
// uzak yazı tipi @import'ları atılır (Masa sayfaları internetten stil yüklemez). npm start / dist / e2e öncesi çalışır.
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const SRC = path.join(ROOT, 'nectar');
const OUT = path.join(ROOT, 'ui', 'nectar');
const SHIM = {
  '@tauri-apps/api/core': 'core.ts', '@tauri-apps/api/event': 'event.ts', '@tauri-apps/api/webviewWindow': 'webviewWindow.ts',
  '@tauri-apps/api/window': 'window.ts', '@tauri-apps/api/app': 'app.ts', '@crabnebula/tauri-plugin-drag': 'drag.ts',
};

const plugin = {
  name: 'masa-nectar',
  setup(b) {
    b.onResolve({ filter: /^@(tauri-apps|crabnebula)\// }, (a) => {
      const f = SHIM[a.path];
      if (!f) return { errors: [{ text: `Masa'da karşılığı yok: ${a.path}` }] };
      return { path: path.join(SRC, 'shim', f) };
    });
    b.onResolve({ filter: /\.svg\?react$/ }, (a) => ({ path: path.join(a.resolveDir, a.path.replace(/\?react$/, '')), namespace: 'svgr' }));
    b.onLoad({ filter: /.*/, namespace: 'svgr' }, (a) => {
      const svg = fs.readFileSync(a.path, 'utf8').replace(/<\?xml[^>]*>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>/g, '').trim();
      const m = /^<svg([^>]*)>([\s\S]*)<\/svg>$/.exec(svg);
      const attrs = {};
      for (const [, k, v] of (m ? m[1] : '').matchAll(/([\w:-]+)="([^"]*)"/g)) {
        if (k === 'class' || k.startsWith('xmlns:')) continue;
        attrs[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
      }
      return {
        contents: `import { createElement } from 'react';
const A = ${JSON.stringify(attrs)}; const H = ${JSON.stringify(m ? m[2] : '')};
export default function Svg(props) { return createElement('svg', { ...A, ...props, dangerouslySetInnerHTML: { __html: H } }); }`,
        loader: 'jsx', resolveDir: path.dirname(a.path),
      };
    });
    b.onLoad({ filter: /\.css$/ }, (a) => ({
      contents: fs.readFileSync(a.path, 'utf8').replace(/@import\s+url\(["']?https?:[^)]*\)\s*;?/g, ''),
      loader: 'css',
    }));
  },
};

async function build({ quiet } = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  await esbuild.build({
    entryPoints: { notch: path.join(SRC, 'masa-entry.ts'), dock: path.join(SRC, 'masa-dock.ts') },
    bundle: true, minify: true, jsx: 'automatic', format: 'iife', target: 'chrome130', outdir: OUT, plugins: [plugin],
    loader: { '.png': 'file', '.svg': 'file', '.woff2': 'file', '.wav': 'file' }, assetNames: 'varlik/[name]-[hash]',
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.MODE': '"production"' },
    legalComments: 'none', logLevel: quiet ? 'error' : 'warning', external: ['../fonts/*'],
  });
  // Nectar'ın public/ klasörü (maskot, sesler, logo) sayfanın yanına.
  fs.cpSync(path.join(SRC, 'public'), OUT, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'assets', 'logo', 'masa.png'), path.join(OUT, 'nectar.png')); // Nectar logosu yerine Masa'nınki
  fs.cpSync(path.join(ROOT, 'ui', 'img', 'maskot'), path.join(OUT, 'maskot'), { recursive: true }); // Masa'nın maskotu
  fs.copyFileSync(path.join(SRC, 'LICENSE'), path.join(OUT, 'LICENSE'));
  for (const f of ['notch.html', 'dock.html']) fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));
}

if (require.main === module) build().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { build };
