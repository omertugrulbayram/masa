// Kart düzeni ve Düzen modu.
// Düzen (state.layout, main/store.js cleanLayout): ana ızgarada (main) sıralı yuvalar ve boyutları (yarım/tam), yan
// sütunda (side) sıralı yuvalar. Yuva = aynı data-slot'u taşıyan kartlar (ör. pix: oda + yerine geçen saat/hafta).
// Düzen modunda (main/windows.js setEditing) kartlar sürüklenir: tutulan kart imleçle gider, öbürleri yumuşakça kayıp
// yer açar (FLIP: konum farkı Web Animations ile kapatılır), bırakılınca yerine oturur. Rafa atılan kart gizlenir,
// raftaki çip sürüklenip bırakılınca geri gelir. Köşedeki ⤢ yarım/tam, × gizle. Her değişiklik hemen kaydedilir.
(() => {
  const NAMES = {
    pix: 'Oda', music: 'Müzik', dates: 'Tarihler', usage: 'Ekran süresi', focus: 'Odak sayacı', weather: 'Hava', sys: 'Sistem',
    fx: 'Piyasa', links: 'Kısayollar', limits: 'Claude', note: 'Not', tasks: 'Yapılacaklar', finder: 'Klasör aç', poem: 'Günün şiiri',
    matches: 'Maçlar', deals: 'Oyun fırsatları', classes: 'Dersler',
  };
  const NO_HIDE = new Set(['pix']); // ayar düğmesi odada
  const NO_SHELF = new Set(['pix', 'focus']); // odak sayacı artık hep gizli (sarkan saat / tam ekran), rafta gösterilmez
  const m = (pairs) => pairs.map(([id, size]) => ({ id, size }));
  // Hazır düzenler: yeri ve gizlenenleri birlikte; listede olmayan kartlar varsayılan bölgelerinin sonuna eklenir.
  const PRESETS = [
    ['Varsayılan', null, []],
    ['Sade', { main: m([['pix', 'full'], ['music', 'full'], ['weather', 'half'], ['dates', 'half'], ['note', 'half'], ['tasks', 'half']]), side: ['poem', 'classes'] },
      ['usage', 'sys', 'fx', 'links', 'limits', 'finder', 'matches', 'deals']],
    ['Öğrenci', { main: m([['pix', 'full'], ['dates', 'half'], ['weather', 'half'], ['note', 'half'], ['tasks', 'half'], ['usage', 'half'], ['links', 'half'], ['music', 'full']]), side: ['classes', 'finder', 'poem'] },
      ['fx', 'sys', 'limits', 'matches', 'deals']],
    ['Müzik', { main: m([['music', 'full'], ['pix', 'full'], ['weather', 'half'], ['usage', 'half'], ['links', 'half'], ['sys', 'half'], ['tasks', 'full']]), side: ['poem', 'finder', 'matches', 'deals'] },
      ['fx', 'limits', 'dates', 'note']],
  ];

  let api = null;
  let editing = false;
  let appliedKey = '';
  let drag = null;
  const zones = () => ({ main: document.querySelector('.stack'), side: document.getElementById('aside') });
  const bar = () => document.getElementById('layoutBar');
  const groupOf = (slot) => [...document.querySelectorAll(`.stack > [data-slot="${slot}"], .aside > [data-slot="${slot}"]`)];
  const fixedSize = (el) => el.classList.contains('date') || el.classList.contains('week'); // oda kapalıyken yarım çift
  const shown = (el) => !el.hidden && !el.classList.contains('off') && !el.classList.contains('carried') && getComputedStyle(el).display !== 'none';
  // Gizlenenler: kaydedilen son liste ana süreçten geri gelene kadar yerel kopyadan okunur (arka arkaya işlemler yarışmasın).
  let localHidden = null;
  const hiddenSet = () => new Set(localHidden || api?.state()?.settings.hidden || []);

  // FLIP: değişiklikten önceki ve sonraki konum farkını kısa bir kayma animasyonuyla kapatır.
  function flip(mutate, skip) {
    const els = [...document.querySelectorAll('.stack > *, .aside > *')].filter((e) => e !== skip);
    const first = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    mutate();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const e of els) {
      const a = first.get(e);
      if (!a || !e.isConnected || !a.width) continue;
      const b = e.getBoundingClientRect();
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      e.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 300, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    }
  }

  // Düzeni DOM'a uygular: yuvaların kartları bölgelerine, sırayla taşınır; ana ızgarada boyut verilir.
  function place(layout) {
    const z = zones();
    const put = (zone, slot, size) => {
      for (const el of groupOf(slot)) {
        zone.append(el);
        if (zone === z.main && size && !fixedSize(el)) el.dataset.size = size;
        if (zone === z.side) delete el.dataset.size;
      }
    };
    for (const e of layout.main) put(z.main, e.id, e.size);
    for (const id of layout.side) put(z.side, id);
  }

  function apply() {
    const layout = api?.state()?.layout;
    if (!layout || drag) return;
    const key = JSON.stringify(layout);
    if (key === appliedKey) { if (editing) syncStands(); return; }
    appliedKey = key;
    if (editing) {
      flip(() => { place(layout); syncStands(); });
      afterChange();
    } else place(layout);
  }

  // Düzen DOM'dan okunur (kaydetmek için).
  function read() {
    const z = zones();
    const seen = new Set();
    const main = [], side = [];
    for (const el of z.main.children) {
      const id = el.dataset?.slot;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const sized = groupOf(id).find((x) => !fixedSize(x));
      main.push({ id, size: sized?.dataset.size === 'full' ? 'full' : 'half' });
    }
    for (const el of z.side.children) {
      const id = el.dataset?.slot;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      side.push(id);
    }
    return { main, side };
  }

  function save(hidden = hiddenSet()) {
    const layout = read();
    localHidden = [...hidden];
    appliedKey = JSON.stringify(layout); // aynı düzen geri gelince yeniden dizilmesin
    window.masa.setSetting('layout', { ...layout, hidden: [...hidden] });
  }

  // Değişiklikten sonra: yerleşim, ölçek, cam ve tıklama alanları yenilenir; sığma uyarısı.
  function afterChange() {
    api.relayout();
    api.fit();
    api.fitClasses();
    setTimeout(() => { api.paintGlass(); api.publishRects(); checkFit(); }, 330);
  }

  function checkFit() {
    const warn = document.getElementById('lbWarn');
    if (!warn) return;
    const z = zones();
    const over = (zone) => [...zone.children].some((e) => shown(e) && e.getBoundingClientRect().bottom > innerHeight - 6);
    const sides = [over(z.main) && 'sağ sütun', over(z.side) && 'sol sütun'].filter(Boolean);
    warn.hidden = !sides.length;
    warn.textContent = sides.length ? `⚠ ${sides.join(' ve ')} ekrana sığmıyor: bir kartı yarım yap ya da rafa at.` : '';
  }

  // ── Düzen modundaki yardımcı öğeler ──
  // Şu an boş (veri yok) yuvaların yeri soluk bir yer tutucuyla görünür, sürüklenebilir.
  function syncStands() {
    const hidden = hiddenSet();
    for (const slot of Object.keys(NAMES)) {
      const group = groupOf(slot).filter((e) => !e.classList.contains('stand'));
      let stand = groupOf(slot).find((e) => e.classList.contains('stand'));
      const empty = group.length && group.every((e) => e.hidden) && !hidden.has(slot) && !NO_SHELF.has(slot);
      if (empty && !stand) {
        stand = document.createElement('section');
        stand.className = 'glass stand';
        stand.dataset.slot = slot;
        const sized = group.find((x) => !fixedSize(x));
        if (sized?.dataset.size) stand.dataset.size = sized.dataset.size;
        stand.innerHTML = `<p><b></b><br>şu an boş · yeri burada</p>`;
        stand.querySelector('b').textContent = NAMES[slot];
        group[group.length - 1].after(stand);
        tools(stand);
      } else if (!empty && stand) stand.remove();
    }
    for (const el of document.querySelectorAll('.stack > .glass, .aside > .glass')) if (!el.querySelector(':scope > .ed-tools') && !fixedSize(el)) tools(el);
  }

  // Kartın köşesindeki düğmeler: ⤢ boyut (yalnız ana ızgarada), × rafa (gizle).
  function tools(el) {
    if (el.querySelector(':scope > .ed-tools') || fixedSize(el)) return;
    const slot = el.dataset.slot;
    const box = document.createElement('div');
    box.className = 'ed-tools';
    const size = document.createElement('button');
    size.type = 'button'; size.className = 'ed-size'; size.title = 'Yarım / tam genişlik'; size.textContent = '⤢';
    size.addEventListener('click', (e) => { e.stopPropagation(); resize(slot); });
    box.append(size);
    if (!NO_HIDE.has(slot)) {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'ed-x'; x.title = 'Rafa kaldır (gizle)'; x.textContent = '×';
      x.addEventListener('click', (e) => { e.stopPropagation(); hide(slot); });
      box.append(x);
    }
    el.append(box);
  }

  function resize(slot) {
    const group = groupOf(slot).filter((x) => !fixedSize(x));
    if (!group.length || group[0].parentElement !== zones().main) return;
    const next = group[0].dataset.size === 'full' ? 'half' : 'full';
    flip(() => { for (const el of group) el.dataset.size = next; api.relayout(); api.fit(); });
    save();
    afterChange();
  }

  function hide(slot) {
    if (NO_HIDE.has(slot)) return;
    const hidden = hiddenSet();
    hidden.add(slot);
    flip(() => { for (const el of groupOf(slot)) { el.classList.add('off'); if (el.classList.contains('stand')) el.remove(); } api.relayout(); });
    save(hidden);
    renderBar(hidden);
    afterChange();
  }

  function show(slot, before = null, zone = null) {
    const hidden = hiddenSet();
    hidden.delete(slot);
    flip(() => {
      for (const el of groupOf(slot)) {
        if (zone) { if (before) zone.insertBefore(el, before); else zone.append(el); }
        el.classList.remove('off');
      }
      syncStands();
      api.relayout();
    });
    save(hidden);
    renderBar(hidden);
    afterChange();
  }

  // ── Araç çubuğu ── (yalnız raf değişince yeniden çizilir; sürüklenen çip bozulmasın)
  let barKey = '';
  function renderBar(hidden = hiddenSet(), force = false) {
    const key = [...hidden].sort().join(',');
    if (!force && key === barKey) return;
    barKey = key;
    const b = bar();
    b.replaceChildren();
    const top = document.createElement('div');
    top.className = 'lb-top';
    top.innerHTML = '<span class="lb-title">Düzen</span><span class="lb-hint">Kartları sürükle · ⤢ boyut · × ya da rafa at: gizle · Esc bitir</span>';
    const done = document.createElement('button');
    done.type = 'button'; done.className = 'lb-btn go'; done.textContent = 'Bitti';
    done.addEventListener('click', () => window.masa.layoutEdit(false));
    top.append(done);
    const presets = document.createElement('div');
    presets.className = 'lb-presets';
    for (const [name, layout, off] of PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'lb-btn'; btn.textContent = name;
      btn.addEventListener('click', () => { localHidden = [...off]; window.masa.setSetting('layout', { ...(layout || { main: [], side: [] }), hidden: off }); });
      presets.append(btn);
    }
    const shelf = document.createElement('div');
    shelf.className = 'lb-shelf';
    shelf.id = 'lbShelf';
    shelf.innerHTML = '<b>Raf</b>';
    const ids = Object.keys(NAMES).filter((id) => hidden.has(id) && !NO_SHELF.has(id));
    if (!ids.length) shelf.insertAdjacentHTML('beforeend', '<small>boş · gizlemek için bir kartı buraya sürükle</small>');
    for (const id of ids) {
      const chip = document.createElement('button');
      chip.type = 'button'; chip.className = 'chip'; chip.dataset.slot = id; chip.textContent = NAMES[id];
      chip.title = 'Sürükleyip istediğin yere bırak ya da tıkla';
      shelf.append(chip);
    }
    const warn = document.createElement('p');
    warn.className = 'lb-warn'; warn.id = 'lbWarn'; warn.hidden = true;
    b.append(top, presets, shelf, warn);
    document.documentElement.style.setProperty('--barH', `${Math.ceil(b.getBoundingClientRect().height) + 12}px`);
  }

  // ── Sürükle bırak ──
  function target(x, y) {
    const shelfEl = document.getElementById('lbShelf');
    const br = bar().getBoundingClientRect();
    if (y <= br.bottom + 4 && x >= br.left && x <= br.right) return { shelf: true, over: !!shelfEl };
    const z = zones();
    const mr = z.main.getBoundingClientRect(), sr = z.side.getBoundingClientRect();
    const zone = x >= mr.left - 7 ? z.main : x >= sr.left - 30 ? z.side : z.side;
    const items = [...zone.children].filter((e) => e !== drag.el && !e.classList.contains('ph') && shown(e));
    if (!items.length) return { zone, ref: null };
    for (const it of items) {
      const r = it.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        const half = zone === z.main && getComputedStyle(it).gridColumnEnd === 'auto';
        const before = half ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
        return { zone, ref: before ? it : it.nextElementSibling };
      }
    }
    const first = items[0].getBoundingClientRect();
    if (y < first.top) return { zone, ref: items[0] };
    // En yakın kartın altına.
    let best = items[items.length - 1], dist = Infinity;
    for (const it of items) {
      const r = it.getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (d < dist) { dist = d; best = it; }
    }
    return { zone, ref: best.nextElementSibling };
  }

  function movePlaceholder(t) {
    const { ph } = drag;
    const shelfEl = document.getElementById('lbShelf');
    shelfEl?.classList.toggle('drop', !!t.shelf && drag.hidable);
    if (!drag.chip) drag.el.classList.toggle('to-shelf', !!t.shelf && drag.hidable); // rafın üstünde küçülür: bırakınca gizlenir
    if (t.shelf) {
      if (drag.hidable && ph.isConnected) flip(() => ph.remove(), drag.el);
      return;
    }
    let ref = t.ref;
    while (ref && (ref === ph || ref === drag.el || ref.classList.contains('carried'))) ref = ref.nextElementSibling;
    if (ph.parentElement === t.zone && (ph.nextElementSibling === ref || (ref && ph.nextElementSibling === drag.el && drag.el.nextElementSibling === ref))) return;
    flip(() => {
      if (t.zone === zones().main) ph.dataset.size = drag.size; else delete ph.dataset.size;
      t.zone.insertBefore(ph, ref);
    }, drag.el);
  }

  function begin(e, el, chip) {
    const slot = (el || chip).dataset.slot;
    const r = (el || chip).getBoundingClientRect();
    const ph = document.createElement('div');
    ph.className = 'ph';
    const sized = groupOf(slot).find((x) => !fixedSize(x));
    const size = sized?.dataset.size || 'half';
    ph.style.height = `${el ? r.height : 90}px`;
    drag = { slot, el: el || chip, chip: !!chip, ph, size, hidable: !NO_HIDE.has(slot), dx: e.clientX - r.left, dy: e.clientY - r.top };
    if (el) {
      for (const g of groupOf(slot)) if (g !== el) g.classList.add('carried');
      el.parentElement.insertBefore(ph, el);
      if (el.parentElement === zones().main) ph.dataset.size = size;
      Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      el.classList.add('dragging');
    } else {
      chip.classList.add('flying');
      Object.assign(chip.style, { left: `${r.left}px`, top: `${r.top}px` });
    }
  }

  function moveTo(e) {
    const { el, dx, dy } = drag;
    el.style.left = `${e.clientX - dx}px`;
    el.style.top = `${e.clientY - dy}px`;
    movePlaceholder(target(e.clientX, e.clientY));
  }

  function end() {
    const { el, ph, slot, chip } = drag;
    const shelfEl = document.getElementById('lbShelf');
    const toShelf = shelfEl?.classList.contains('drop');
    shelfEl?.classList.remove('drop');
    const last = el.getBoundingClientRect();
    const d = drag;
    drag = null;
    if (chip) {
      el.classList.remove('flying'); el.style.left = ''; el.style.top = '';
      if (ph.isConnected) { const zone = ph.parentElement; const before = ph.nextElementSibling; ph.remove(); show(slot, before, zone); }
      return;
    }
    el.classList.remove('dragging', 'to-shelf');
    for (const k of ['left', 'top', 'width', 'height']) el.style[k] = '';
    if (toShelf || !ph.isConnected) {
      // Rafa: kart eski yerine döner ve gizlenir.
      for (const g of groupOf(slot)) g.classList.remove('carried');
      ph.remove();
      hide(slot);
      return;
    }
    // Yerine oturur: yuvanın kartları yer tutucunun yerine, kart imleçteki yerinden süzülerek iner.
    const zone = ph.parentElement;
    flip(() => {
      for (const g of groupOf(slot)) {
        g.classList.remove('carried');
        zone.insertBefore(g, ph);
        if (zone === zones().main && !fixedSize(g)) g.dataset.size = d.size;
        if (zone === zones().side) delete g.dataset.size;
      }
      ph.remove();
      api.relayout();
      api.fit();
    }, el);
    const now = el.getBoundingClientRect();
    el.animate([{ translate: `${last.left - now.left}px ${last.top - now.top}px`, scale: 1.03 }, { translate: '0 0', scale: 1 }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    save();
    afterChange();
  }

  let press = null;
  function onDown(e) {
    if (!editing || e.button !== 0 || e.target.closest('.ed-tools')) return;
    const chip = e.target.closest('.chip');
    const el = chip ? null : e.target.closest('.stack > .glass, .aside > .glass');
    if (!chip && !el) return;
    press = { x: e.clientX, y: e.clientY, el, chip, id: e.pointerId };
    (chip || el).setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (!press) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return;
      begin(e, press.el, press.chip);
    }
    moveTo(e);
  }
  function onUp() {
    if (!press) return;
    const p = press;
    press = null;
    if (drag) { end(); return; }
    if (p.chip) show(p.chip.dataset.slot); // çipe tıklama: kart yerinde (son bilinen yerinde) geri gelir
  }
  addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);
  // Düzen modunda kartların kendi tıklamaları (şiir rulosu, fırsatlar, kısayollar…) çalışmaz.
  addEventListener('click', (e) => {
    if (!editing || e.target.closest('.ed-tools, .layout-bar')) return;
    if (e.target.closest('.stack, .aside')) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  addEventListener('keydown', (e) => { if (editing && e.key === 'Escape') window.masa.layoutEdit(false); });

  function setEditing(on) {
    if (on === editing) return;
    editing = on;
    document.body.classList.toggle('editing', on);
    bar().hidden = !on;
    if (on) {
      renderBar(hiddenSet(), true);
      syncStands();
      // Titreme kart kart biraz farklı zamanda başlasın.
      document.querySelectorAll('.stack > .glass, .aside > .glass').forEach((el, i) => el.style.setProperty('--jd', `${-(i * 0.07) % 0.32}s`));
    } else {
      document.querySelectorAll('.ed-tools, .glass.stand, .ph').forEach((x) => x.remove());
      document.querySelectorAll('.carried, .dragging').forEach((x) => {
        x.classList.remove('carried', 'dragging');
        for (const k of ['left', 'top', 'width', 'height']) x.style[k] = '';
      });
      drag = null; press = null;
    }
    afterChange();
  }

  window.Layout = {
    attach(a) {
      api = a;
      window.masa.onLayoutEdit?.(setEditing);
    },
    apply,
    get editing() { return editing; },
    onState() {
      const back = api?.state()?.settings.hidden || [];
      if (localHidden && [...back].sort().join() === [...localHidden].sort().join()) localHidden = null;
      if (editing && !drag) { renderBar(); syncStands(); checkFit(); }
    },
  };
})();
