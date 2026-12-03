// Masa maskotu (3.77, ilk açılış): logodaki lila cam kart karakteri. Kurulumda konuşma balonuyla yol gösterir.
// Şimdilik kodla çizilir (göz kırpar, imleci izler, el sallar, gösterir, düşünür, sevinir); maskot görselleri
// ui/img/maskot/<poz>.png olarak gelince IMAGES'e eklenir ve o pozda görsel kullanılır (nefes/zıplama yine kodla).
// Kullanım: const g = MasaGuide.create(canvas); g.pose('wave'); g.cheer(); g.stop();
(() => {
  // Poz → ui/img/maskot/<dosya>.png (tools/maskot/hazirla.py: ayakları aynı çizgide, 400×400, şeffaf).
  const IMAGES = {
    idle: '01-idle', blink: '02-blink', wave: '03-wave', point: '04-point', think: '05-think', cheer: '06-cheer',
    thumbs: '07-thumbs', music: '08-music', football: '09-football', student: '10-student', paint: '11-paint',
    sleep: '12-sleep', carry: '13-carry', sad: '14-sad',
  };
  const POSES = ['idle', 'wave', 'point', 'think', 'cheer', 'sad'];
  const FALLBACK = { student: 'think', football: 'wave', music: 'idle', paint: 'point', sleep: 'idle', thumbs: 'cheer' };
  const INK = '#15172a';
  const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const imgs = {};
  for (const [p, f] of Object.entries(IMAGES)) { const im = new Image(); im.src = `img/maskot/${f}.png`; imgs[p] = im; }
  const ready = (im) => im?.complete && im.naturalWidth > 0;

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function create(canvas) {
    const g = canvas.getContext('2d');
    let pose = 'idle', poseAt = 0, cheerAt = -10, hopAt = -10, raf = 0, running = true;
    let nextBlink = 1.8, blinkAt = -10;
    let mx = 0, my = 0; // imleç yönü (-1..1)
    const t0 = performance.now();
    const sparks = [];

    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height * 0.45;
      mx = Math.max(-1, Math.min(1, (e.clientX - cx) / 400));
      my = Math.max(-1, Math.min(1, (e.clientY - cy) / 300));
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    function arm(side, ang, s, wave) {
      // Kısa, yuvarlak kol: gövdenin yanından çıkar. ang: 0 aşağı, π/2 yana, π yukarı.
      const x0 = side * s * 0.5, y0 = s * 0.12;
      const len = s * 0.3, w = s * 0.13;
      g.save();
      g.translate(x0, y0);
      g.rotate(-side * (ang + wave));
      const grad = g.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, '#c9cdfb');
      grad.addColorStop(1, '#a7acf3');
      g.fillStyle = grad;
      rr(g, -w / 2, 0, w, len, w / 2);
      g.fill();
      g.restore();
    }

    function draw() {
      if (!running) return;
      raf = requestAnimationFrame(draw);
      const t = (performance.now() - t0) / 1000;
      const dpr = devicePixelRatio || 1;
      const W = canvas.clientWidth, H = canvas.clientHeight;
      if (!W || !H) return;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const calm = reduce();
      const s = Math.min(W, H) * 0.56; // gövde boyu
      const cx = W / 2, base = H * 0.86;

      if (t > nextBlink) { blinkAt = t; nextBlink = t + 2.2 + Math.random() * 3; }

      // Zıplama: adım değişiminde bir kez (hop), sevinçte iki kez (cheer).
      let jump = 0, squash = calm ? 0 : Math.sin(t * 2.6) * 0.018;
      const hop = t - hopAt, ch = t - cheerAt;
      if (!calm && ch < 1.3) {
        const ph = ch / 0.65, k = ph % 1;
        jump = -Math.sin(k * Math.PI) * (ph < 1 ? s * 0.32 : s * 0.18);
        squash = k < 0.1 || k > 0.9 ? 0.09 : -0.05;
      } else if (!calm && hop < 0.45) {
        const k = hop / 0.45;
        jump = -Math.sin(k * Math.PI) * s * 0.14;
        squash = k < 0.15 || k > 0.85 ? 0.06 : -0.03;
      }
      const bob = calm ? 0 : Math.sin(t * 2.2) * s * 0.025;

      // Zemin gölgesi.
      const lift = Math.min(1, -jump / (s * 0.35));
      g.fillStyle = `rgba(0,0,0,${0.32 - lift * 0.16})`;
      g.beginPath();
      g.ellipse(cx, base + s * 0.04, s * 0.44 * (1 - lift * 0.35), s * 0.065, 0, 0, Math.PI * 2);
      g.fill();

      g.save();
      g.translate(cx, base + jump + bob);
      g.scale(1 + squash, 1 - squash);

      // Görsel varsa: ayaklar zemin çizgisinde, hafif yalpalama; normal duruşta göz kırpma için kapalı göz görseli.
      let img = imgs[pose];
      if (ready(img)) {
        const bl = t - blinkAt;
        if (pose === 'idle' && !calm && bl < 0.14 && ready(imgs.blink)) img = imgs.blink;
        const D = Math.min(W, H * 1.02);
        g.rotate(calm ? 0 : Math.sin(t * 1.3) * 0.025);
        g.drawImage(img, -D / 2, -D * 0.985, D, D);
        g.restore();
        sparkle(t);
        return;
      }

      g.translate(0, -s * 0.55);
      const tilt = pose === 'think' ? -0.08 : pose === 'point' ? 0.05 : Math.sin(t * 1.3) * 0.03;
      g.rotate(calm ? 0 : tilt);

      // Kollar (gövdenin arkasında kalan kısım önce).
      const wv = Math.sin(t * 9) * 0.35;
      let la = 0.25, ra = 0.25, rw = 0, lw = 0;
      if (pose === 'wave') { ra = 2.5; rw = calm ? 0 : wv; }
      if (pose === 'point') { ra = 1.6; }
      if (pose === 'think') { la = 2.35; }
      if (pose === 'cheer') { la = 2.6; ra = 2.6; lw = calm ? 0 : -wv * 0.4; rw = calm ? 0 : wv * 0.4; }
      if (pose === 'sad') { la = 0.1; ra = 0.1; }
      arm(-1, la, s, lw);
      arm(1, ra, s, rw);

      // Arkadaki kart.
      let grad = g.createLinearGradient(0, -s / 2, 0, s / 2);
      grad.addColorStop(0, '#9698e8');
      grad.addColorStop(1, '#6c6ec8');
      g.fillStyle = grad;
      rr(g, -s / 2 - s * 0.14, -s / 2 - s * 0.12, s, s, s * 0.26);
      g.fill();
      // Öndeki kart.
      grad = g.createLinearGradient(0, -s / 2, 0, s / 2);
      grad.addColorStop(0, '#d8dbff');
      grad.addColorStop(1, '#aab0f6');
      g.fillStyle = grad;
      rr(g, -s / 2, -s / 2, s, s, s * 0.26);
      g.fill();
      // Cam parlaması.
      grad = g.createLinearGradient(0, -s / 2, 0, -s * 0.1);
      grad.addColorStop(0, 'rgba(255,255,255,.5)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      rr(g, -s * 0.42, -s * 0.45, s * 0.84, s * 0.34, s * 0.17);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.45)';
      g.lineWidth = Math.max(1, s * 0.012);
      rr(g, -s / 2, -s / 2, s, s, s * 0.26);
      g.stroke();

      // Gözler.
      let lx = mx * s * 0.05, ly = my * s * 0.035;
      if (pose === 'think') { lx = s * 0.04; ly = -s * 0.06; }
      if (pose === 'point') { lx = s * 0.06; ly = 0; }
      const bl = t - blinkAt;
      let open = bl < 0.15 ? Math.abs(Math.cos((bl / 0.15) * Math.PI)) : 1;
      if (calm) open = 1;
      const happy = pose === 'cheer';
      const ew = s * 0.19, eh = s * 0.27 * Math.max(0.1, open);
      g.fillStyle = INK;
      g.strokeStyle = INK;
      g.lineCap = 'round';
      for (const ex of [-s * 0.17, s * 0.17]) {
        const x = ex + lx, y = -s * 0.04 + ly;
        if (happy) {
          g.lineWidth = s * 0.05;
          g.beginPath();
          g.arc(x, y + s * 0.04, ew * 0.48, Math.PI * 1.15, Math.PI * 1.85);
          g.stroke();
          continue;
        }
        g.beginPath();
        g.ellipse(x, y, ew / 2, eh / 2, 0, 0, Math.PI * 2);
        g.fill();
        if (open > 0.5) {
          g.fillStyle = '#fff';
          g.beginPath(); g.arc(x + ew * 0.16, y - eh * 0.22, ew * 0.16, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc(x - ew * 0.12, y + eh * 0.16, ew * 0.07, 0, Math.PI * 2); g.fill();
          g.fillStyle = INK;
        }
      }
      // Ağız.
      g.lineWidth = s * 0.04;
      g.beginPath();
      if (pose === 'sad') g.arc(s * 0.12, s * 0.3, s * 0.09, Math.PI * 1.15, Math.PI * 1.85);
      else if (happy) g.arc(0, s * 0.17, s * 0.13, Math.PI * 0.1, Math.PI * 0.9);
      else if (pose === 'think') { g.moveTo(s * 0.08, s * 0.22); g.lineTo(s * 0.2, s * 0.2); }
      else g.arc(s * 0.15, s * 0.14, s * 0.09, Math.PI * 0.15, Math.PI * 0.8);
      g.stroke();
      // Düşünürken: kol çenede (önde).
      if (pose === 'think') {
        g.fillStyle = '#c3c8fa';
        g.beginPath(); g.ellipse(-s * 0.06, s * 0.36, s * 0.08, s * 0.06, 0, 0, Math.PI * 2); g.fill();
      }
      g.restore();
      sparkle(t);
    }

    function sparkle(t) {
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.life--;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        const k = p.life / p.max, r = p.r * (0.4 + 0.6 * k);
        g.fillStyle = p.c;
        g.globalAlpha = k;
        g.beginPath();
        for (let j = 0; j < 8; j++) {
          const a = (j * Math.PI) / 4, q = j % 2 ? r * 0.35 : r;
          g.lineTo(p.x + Math.cos(a + t) * q, p.y + Math.sin(a + t) * q);
        }
        g.closePath();
        g.fill();
        g.globalAlpha = 1;
      }
    }

    function burst() {
      if (reduce()) return;
      const W = canvas.clientWidth, H = canvas.clientHeight;
      const cols = ['#b4befe', '#cba6f7', '#f9e2af', '#a6e3a1', '#ffffff', '#f5c2e7'];
      for (let i = 0; i < 30; i++) {
        const a = Math.random() * Math.PI * 2, v = 1.5 + Math.random() * 3;
        const life = 40 + Math.random() * 30;
        sparks.push({ x: W / 2, y: H * 0.45, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life, max: life, r: 3 + Math.random() * 4, c: cols[i % cols.length] });
      }
    }

    draw();
    return {
      pose(p) {
        // Görseli olmayan poz (ör. 'football') kodla çizilen karşılığına düşer.
        const q = ready(imgs[p]) || POSES.includes(p) ? p : FALLBACK[p] || 'idle';
        if (q === pose) return;
        pose = q;
        poseAt = performance.now();
      },
      hop() { hopAt = (performance.now() - t0) / 1000; },
      cheer() { pose = 'cheer'; cheerAt = (performance.now() - t0) / 1000; burst(); },
      get current() { return pose; },
      get since() { return poseAt; },
      stop() { running = false; cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); },
      start() { if (running) return; running = true; window.addEventListener('pointermove', onMove, { passive: true }); draw(); },
    };
  }

  window.MasaGuide = { create, poses: POSES };
})();
