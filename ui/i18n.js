// Dil (3.64): Ayarlar → Genel → Dil. Türkçe varsayılandır ve bu dosya Türkçede hiçbir şey yapmaz.
// English seçiliyse sayfadaki Türkçe yazılar ui/i18n-en.js sözlüğüyle çevrilir: yazı düğümleri ve title / placeholder /
// aria-label; sonradan değişen yazılar MutationObserver ile. Sözlükte olmayan yazı Türkçe kalır.
// Yeni metin eklerken: node tools/i18n/extract.js çevrilmemişleri listeler.
(() => {
  const EN = window.MASA_EN;
  if (!EN || !window.masa) return;
  const ATTRS = ['title', 'placeholder', 'aria-label'];
  let lang = 'tr';
  let obs = null;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'CODE', 'TEXTAREA']);

  function text(node) {
    const v = node.nodeValue;
    if (!v || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(v)) return;
    if (node.parentElement && (SKIP.has(node.parentElement.tagName) || node.parentElement.isContentEditable)) return;
    const out = EN.translate(v);
    if (out != null && out !== v) node.nodeValue = out;
  }
  function attrs(el) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const out = EN.translate(v);
      if (out != null && out !== v) el.setAttribute(a, out);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1 || SKIP.has(root.tagName)) return;
    attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) text(n); else if (!SKIP.has(n.tagName)) attrs(n);
    }
  }
  function start() {
    if (obs) return;
    document.documentElement.lang = 'en';
    document.title = EN.translate(document.title) ?? document.title;
    walk(document.body);
    // Tuvale çizilen yazılar (Masa özeti kartı, kartpostal, sahnelerdeki yazılar).
    for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
      if (!C || C.prototype.__masaT) continue;
      C.prototype.__masaT = true;
      for (const fn of ['fillText', 'strokeText', 'measureText']) {
        const orig = C.prototype[fn];
        C.prototype[fn] = function (s, ...rest) { return orig.call(this, typeof s === 'string' ? EN.translate(s) ?? s : s, ...rest); };
      }
    }
    obs = new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') attrs(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function set(next) {
    next = next === 'en' ? 'en' : 'tr';
    if (next === lang) return;
    const was = lang;
    lang = next;
    if (next === 'en') {
      if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
    } else if (was === 'en') {
      location.reload(); // Türkçeye dönüş: sayfa özgün yazılarıyla yeniden yüklenir
    }
  }
  window.MasaLang = { get: () => lang, t: (s) => (lang === 'en' ? EN.translate(s) ?? s : s) };
  window.masa.getLang?.().then(set).catch(() => {});
  window.masa.onState?.((s) => set(s?.settings?.lang));
})();
