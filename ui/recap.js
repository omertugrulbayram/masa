// Masa özeti kartı: 1080×1350 (4:5, paylaşmaya uygun). Arka plan seçili duvar kağıdı tarzı, üstünde cam kutular:
// dönemin unvanı, ekran süresi / odak / müzik, en çok kullanılan uygulamalar ve en çok dinlenen şarkılar.
// Veri ana süreçten (store.recap) gelir; burada yalnız çizilir.
(() => {
  const W = 1080, H = 1350, PAD = 72;
  const FONT = 'Outfit, "Segoe UI", sans-serif';
  const INK = '#f4f6ff', MUTED = 'rgba(232,236,255,.62)', GOLD = '#ffd678', BLUE = '#a9c1ff';

  const cleanApp = (n) => String(n || '').replace(/\.Root$/i, '').replace(/\.exe$/i, '');
  function dur(secs, short) {
    const m = Math.round(secs / 60);
    if (m < 60) return `${m} dk`;
    const h = Math.floor(m / 60), r = m % 60;
    return short || h >= 10 || !r ? `${h} sa` : `${h} sa ${r} dk`;
  }

  function font(g, size, weight = 400) { g.font = `${weight} ${size}px ${FONT}`; }
  // Yazı sığmazsa önce küçülür (en çok minSize'a), yine sığmazsa sonu "…" ile kesilir.
  function text(g, s, x, y, { size = 28, weight = 400, color = INK, max = W, align = 'left', minSize = size * 0.6 } = {}) {
    s = String(s);
    let fs = size;
    font(g, fs, weight);
    while (g.measureText(s).width > max && fs > minSize) { fs -= 1; font(g, fs, weight); }
    if (g.measureText(s).width > max) {
      while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1);
      s = `${s.trimEnd()}…`;
    }
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, y);
    g.textAlign = 'left';
    return fs;
  }
  function glass(g, x, y, w, h, r = 28) {
    g.fillStyle = 'rgba(255,255,255,.085)';
    g.strokeStyle = 'rgba(255,255,255,.16)';
    g.lineWidth = 1.5;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.stroke();
  }
  // Küçük pixel kedi başı (köşede imza): 1 kürk, 2 göz, 3 burun.
  const CAT = ['1.......1', '11.....11', '111111111', '112111211', '111131111', '.1111111.', '..11111..'];
  function cat(g, x, y, s, color) {
    CAT.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '.') return;
      g.fillStyle = c === '2' ? '#ffd678' : c === '3' ? '#ffb3c7' : color;
      g.fillRect(x + i * s, y + j * s, s, s);
    }));
  }

  function stat(g, x, y, w, h, label, big, sub, color) {
    glass(g, x, y, w, h, 26);
    text(g, label, x + 28, y + 50, { size: 24, weight: 500, color: MUTED, max: w - 56 });
    text(g, big, x + 28, y + 122, { size: 60, weight: 600, color, max: w - 56 });
    text(g, sub, x + 28, y + h - 30, { size: 22, color: MUTED, max: w - 56 });
  }

  async function draw(canvas, r, state) {
    try { await Promise.all([document.fonts.load(`600 40px Outfit`), document.fonts.load(`400 40px Outfit`), document.fonts.load(`500 40px Outfit`)]); } catch {}
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d', { willReadFrequently: true }); // Flow.render okur (getImageData)
    // Arka plan: seçili duvar kağıdı, üstü koyulaşan bir perde.
    const view = { ...window.Flow.viewFrom(state), wx: 'none' };
    window.Flow.render(g, W, H, view);
    const veil = g.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, 'rgba(6,8,22,.42)'); veil.addColorStop(0.45, 'rgba(6,8,22,.62)'); veil.addColorStop(1, 'rgba(6,8,22,.84)');
    g.fillStyle = veil; g.fillRect(0, 0, W, H);

    // Başlık
    font(g, 24, 600);
    g.letterSpacing = '6px';
    text(g, 'MASA ÖZETİ', PAD, 118, { size: 24, weight: 600, color: GOLD });
    text(g, r.title.toLocaleUpperCase('tr-TR'), W - PAD, 118, { size: 24, weight: 600, color: MUTED, align: 'right' });
    g.letterSpacing = '0px';
    text(g, r.label, PAD, 228, { size: 96, weight: 600, max: W - PAD * 2 });

    // Unvan
    glass(g, PAD, 278, W - PAD * 2, 190);
    text(g, 'Bu dönemin unvanı', PAD + 36, 334, { size: 24, color: MUTED });
    text(g, r.persona, PAD + 36, 410, { size: 66, weight: 600, color: GOLD, max: W - PAD * 2 - 72, minSize: 34 });
    text(g, r.line, PAD + 36, 448, { size: 25, color: INK, max: W - PAD * 2 - 72 });

    // Üç sayı
    const sw = (W - PAD * 2 - 2 * 24) / 3, sy = 500, sh = 200;
    const perDay = r.activeDays ? r.screen / r.activeDays : 0;
    stat(g, PAD, sy, sw, sh, 'Ekran süresi', r.screen ? dur(r.screen, true) : '—', r.activeDays > 1 ? `günde ${dur(perDay)}` : r.activeDays ? '1 gün' : 'kayıt yok', INK);
    stat(g, PAD + sw + 24, sy, sw, sh, 'Odak', r.focus.count ? `${r.focus.count} tur` : '—',
      r.focus.count ? `${dur(r.focus.mins * 60)}${r.focus.streak > 1 ? ` · ${r.focus.streak} gün seri` : ''}` : 'tur yok', BLUE);
    stat(g, PAD + (sw + 24) * 2, sy, sw, sh, 'Müzik', r.music.secs >= 60 ? dur(r.music.secs, true) : '—', r.music.songCount ? `${r.music.songCount} şarkı` : 'kayıt yok', '#ffb3c7');

    // Listeler
    const ly = 732, lh = Array.isArray(r.pixels) && r.pixels.length ? 404 : 440, lw = (W - PAD * 2 - 24) / 2;
    glass(g, PAD, ly, lw, lh);
    text(g, 'En çok kullanılan', PAD + 32, ly + 58, { size: 26, weight: 600 });
    const top = r.apps[0]?.secs || 1;
    if (!r.apps.length) text(g, 'Henüz kayıt yok', PAD + 32, ly + 120, { size: 24, color: MUTED });
    r.apps.forEach((a, i) => {
      const y = ly + 116 + i * 64;
      text(g, cleanApp(a.name), PAD + 32, y, { size: 25, weight: 500, max: lw - 150, minSize: 25 });
      text(g, dur(a.secs, true), PAD + lw - 32, y, { size: 22, color: MUTED, align: 'right' });
      g.fillStyle = 'rgba(255,255,255,.1)';
      g.beginPath(); g.roundRect(PAD + 32, y + 14, lw - 64, 8, 4); g.fill();
      const bar = g.createLinearGradient(PAD + 32, 0, PAD + lw - 32, 0);
      bar.addColorStop(0, BLUE); bar.addColorStop(1, '#d3e1ff');
      g.fillStyle = bar;
      g.beginPath(); g.roundRect(PAD + 32, y + 14, Math.max(8, (lw - 64) * (a.secs / top)), 8, 4); g.fill();
    });

    const rx = PAD + lw + 24;
    glass(g, rx, ly, lw, lh);
    text(g, 'En çok dinlenen', rx + 32, ly + 58, { size: 26, weight: 600 });
    if (!r.music.songs.length) {
      text(g, 'Şarkı kaydı yok', rx + 32, ly + 120, { size: 24, color: MUTED });
      text(g, 'Müzik çaldıkça burada', rx + 32, ly + 156, { size: 22, color: MUTED });
      text(g, 'en çok dinlediklerin görünür.', rx + 32, ly + 186, { size: 22, color: MUTED });
    }
    r.music.songs.forEach((s, i) => {
      const y = ly + 112 + i * 64;
      text(g, String(i + 1), rx + 32, y + 8, { size: 30, weight: 600, color: i ? MUTED : GOLD });
      text(g, s.title, rx + 70, y, { size: 24, weight: 500, max: lw - 102, minSize: 24 });
      text(g, [s.artist, dur(s.secs)].filter(Boolean).join(' · '), rx + 70, y + 28, { size: 19, color: MUTED, max: lw - 102, minSize: 19 });
    });

    // Yıl özeti: yılın pikselleri (hafta sütunları, pazartesi üstte), listelerin altında.
    if (Array.isArray(r.pixels) && r.pixels.length) {
      const MOOD = { 1: '#5b6ee1', 2: '#8f86c4', 3: '#a9b0c4', 4: '#6fcf97', 5: '#f2c14e' };
      const first = new Date(`${r.pixels[0][4]}T12:00:00`), off = (first.getDay() + 6) % 7, cs = 7;
      const gx = PAD, gy = ly + lh + 18;
      r.pixels.forEach(([mood, focus, secs, future], i) => {
        const n = i + off;
        const k = Math.min(1, focus / 4 * 0.6 + secs / (8 * 3600) * 0.4);
        g.fillStyle = future ? 'rgba(255,255,255,.05)' : mood ? MOOD[mood] : focus || secs > 600
          ? `rgb(${Math.round(40 + 40 * k)},${Math.round(70 + 110 * k)},${Math.round(90 + 90 * k)})` : 'rgba(255,255,255,.12)';
        g.fillRect(gx + Math.floor(n / 7) * cs, gy + (n % 7) * cs, cs - 1, cs - 1);
      });
      text(g, 'Yılın pikselleri', gx + 54 * cs + 18, gy + 30, { size: 22, weight: 600, color: INK });
      text(g, 'her gün bir kare', gx + 54 * cs + 18, gy + 56, { size: 19, color: MUTED });
    }

    // Alt satır
    const facts = [];
    if (r.best) facts.push(`En yoğun gün ${r.best.label}, ${dur(r.best.secs)}`);
    if (r.music.artists[0]) facts.push(`En çok ${r.music.artists[0].name}`);
    else if (r.busiest) facts.push(`En çok ${r.busiest} günleri`);
    text(g, facts.join('  ·  ') || 'Masa açık kaldıkça burası dolar.', PAD, H - 92, { size: 24, color: MUTED, max: W - PAD * 2 - 140 });
    cat(g, W - PAD - 9 * 6, H - 126, 6, 'rgba(244,246,255,.88)');
    text(g, 'masa', W - PAD - 64, H - 92, { size: 26, weight: 600, color: INK, align: 'right' });
  }

  window.MasaRecap = { draw, W, H };
})();
