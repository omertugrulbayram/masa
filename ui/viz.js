// Müzik görselleştirici: müzik kartının altındaki şerit. Bilgisayardan çıkan ses (loopback, main/viz.js izin verir)
// AnalyserNode ile frekanslara ayrılır; 32 bant logaritmik aralıklı (40 Hz – 14 kHz). Ses alınamazsa (izin, sürücü)
// Windows'un ses seviyesiyle (media:level) yaklaşık bir görüntü çizilir. Yalnız müzik çalarken ve kart görünürken açık.
// Tarzlar: cubuk (çubuklar), ayna (ortadan iki yana), dalga (dalga biçimi), pixel (blok yığın + düşen tepe).
(() => {
  const BANDS = 32;
  let stream = null, ac = null, an = null, freq = null, wave = null, starting = false, failUntil = 0;
  let canvas = null, style = 'cubuk', on = false, raf = 0, color = '200, 210, 255';
  const level = new Float32Array(BANDS), peak = new Float32Array(BANDS), peakAt = new Float32Array(BANDS);
  let edges = null;

  async function open() {
    if (stream || starting || Date.now() < failUntil) return;
    starting = true;
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: { width: 1, height: 1, frameRate: 1 } });
      for (const t of s.getVideoTracks()) { t.stop(); s.removeTrack(t); }
      if (!s.getAudioTracks().length) throw new Error('ses izi yok');
      stream = s;
      if (!on) later();
      ac = new AudioContext();
      an = ac.createAnalyser();
      an.fftSize = 2048;
      an.smoothingTimeConstant = 0.72;
      an.minDecibels = -88;
      an.maxDecibels = -22;
      ac.createMediaStreamSource(stream).connect(an);
      freq = new Uint8Array(an.frequencyBinCount);
      wave = new Uint8Array(an.fftSize);
      const hz = ac.sampleRate / an.fftSize;
      edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.max(1, Math.round((40 * (14000 / 40) ** (i / BANDS)) / hz)));
      stream.getAudioTracks()[0].addEventListener('ended', close);
    } catch (e) {
      failUntil = Date.now() + 60000; // bir dakika sonra yeniden dener; o arada yaklaşık görüntü
      console.warn('görselleştirici sesi alınamadı', e?.message || e);
    } finally { starting = false; }
  }
  // Şarkı geçişinde ya da kısa duraklamada yakalama açık kalır (yeniden izin istemek gereksiz); 20 sn sonra kapanır.
  let closeTimer = 0;
  function later() { clearTimeout(closeTimer); closeTimer = setTimeout(() => { if (!on) close(); }, 20000); }
  function close() {
    clearTimeout(closeTimer);
    for (const t of stream?.getTracks() || []) t.stop();
    stream = null;
    an = null;
    ac?.close().catch(() => {});
    ac = null;
  }

  // Bantların hedef değerleri (0..1).
  function sample() {
    const target = new Float32Array(BANDS);
    if (an) {
      an.getByteFrequencyData(freq);
      for (let b = 0; b < BANDS; b++) {
        let m = 0;
        for (let i = edges[b]; i < Math.max(edges[b] + 1, edges[b + 1]); i++) m = Math.max(m, freq[i] || 0);
        // Yüksek frekanslar doğal olarak zayıf: biraz yükselt.
        target[b] = Math.min(1, ((m / 255) ** 1.4) * (1 + b / BANDS * 0.6));
      }
    } else {
      // Yaklaşık: tek ses seviyesi + bantlara yayılan yumuşak rastgelelik.
      const lv = window.masaLevel || 0, t = performance.now() / 1000;
      for (let b = 0; b < BANDS; b++) target[b] = lv * (0.45 + 0.4 * Math.sin(t * (2 + b * 0.37) + b) ** 2) * (1 - b / BANDS * 0.5);
    }
    return target;
  }

  // Saniyede en çok 30 kare: Masa ekran kartı kullanmıyor, çizim işlemcide.
  let lastDraw = 0;
  function draw(ts) {
    raf = on ? requestAnimationFrame(draw) : 0;
    if (!canvas || !on || ts - lastDraw < 32) return;
    lastDraw = ts;
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = devicePixelRatio || 1;
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, W, H);
    const target = sample();
    const now = performance.now();
    for (let b = 0; b < BANDS; b++) {
      level[b] = target[b] > level[b] ? level[b] + (target[b] - level[b]) * 0.55 : level[b] * 0.86 + target[b] * 0.14;
      if (level[b] >= peak[b]) { peak[b] = level[b]; peakAt[b] = now; } else if (now - peakAt[b] > 260) peak[b] = Math.max(0, peak[b] - 0.018);
    }
    const col = (a) => `rgba(${color}, ${a})`;
    if (style === 'dalga') {
      g.lineWidth = Math.max(1.5, H / 14);
      g.lineJoin = g.lineCap = 'round';
      const grad = g.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, col(0.15)); grad.addColorStop(0.5, col(0.95)); grad.addColorStop(1, col(0.15));
      g.strokeStyle = grad;
      g.beginPath();
      const pts = 96;
      // Kısık seste de dalga görünsün: karedeki en büyük sapmaya göre yükseltilir (en çok 6 kat).
      let gain = 1;
      if (an) {
        an.getByteTimeDomainData(wave);
        let sq = 0;
        for (let i = 0; i < wave.length; i++) sq += ((wave[i] - 128) / 128) ** 2;
        const rms = Math.sqrt(sq / wave.length);
        gain = rms < 0.004 ? 1 : Math.min(8, 0.32 / rms);
      }
      for (let i = 0; i <= pts; i++) {
        let v;
        if (an) v = ((wave[Math.floor((i / pts) * (wave.length - 1))] - 128) / 128) * gain; else {
          const lv = window.masaLevel || 0;
          v = lv * 0.8 * Math.sin(i * 0.42 + now / 140) * Math.sin(i * 0.07 + now / 900);
        }
        const x = (i / pts) * W, y = H / 2 + Math.max(-1, Math.min(1, v)) * H * 0.46 * Math.sin((i / pts) * Math.PI);
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.stroke();
      return;
    }
    const gap = W / BANDS * 0.28, bw = W / BANDS - gap;
    for (let b = 0; b < BANDS; b++) {
      const x = b * (bw + gap) + gap / 2, v = level[b];
      if (style === 'pixel') {
        // Bloklar: 9 sıra, en az bir blok hep yanar.
        const rows = 9, ch = Math.max(2, Math.floor(H / rows) - 1), cw = Math.max(2, Math.round(bw));
        const n = Math.max(1, Math.round(v * rows));
        for (let k = 0; k < n; k++) { g.fillStyle = col(0.5 + 0.5 * (k / rows)); g.fillRect(Math.round(x), H - (k + 1) * (ch + 1), cw, ch); }
        const pk = Math.round(peak[b] * rows);
        if (pk > n) { g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(Math.round(x), H - pk * (ch + 1), cw, Math.max(1, Math.round(ch / 2))); }
      } else if (style === 'ayna') {
        // Ortadan iki yana: bas ortada.
        const i = b < BANDS / 2 ? BANDS / 2 - 1 - b : b - BANDS / 2;
        const h = Math.max(bw * 0.6, level[i * 2] * H);
        g.fillStyle = col(0.45 + 0.55 * level[i * 2]);
        g.beginPath(); g.roundRect(x, (H - h) / 2, bw, h, bw / 2); g.fill();
      } else {
        const h = Math.max(bw * 0.6, v * H);
        g.fillStyle = col(0.4 + 0.6 * v);
        g.beginPath(); g.roundRect(x, H - h, bw, h, [bw / 2, bw / 2, 1, 1]); g.fill();
        if (peak[b] > 0.04) { g.fillStyle = col(0.9); g.fillRect(x, H - peak[b] * H - 2 * dpr, bw, 1.5 * dpr); }
      }
    }
  }

  // Kartlar sayfası her durumda çağırır: açık olmalı mı, hangi tarz, hangi tuval, vurgu rengi.
  function set(want, nextStyle, el, acc) {
    canvas = el;
    style = nextStyle;
    if (acc) color = acc;
    if (want && !on) {
      on = true;
      open();
      if (!raf) raf = requestAnimationFrame(draw);
    } else if (!want && on) {
      on = false;
      level.fill(0); peak.fill(0);
      if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
      later();
    } else if (want && !stream && !starting) open();
    if (want) clearTimeout(closeTimer);
  }

  window.MasaViz = { set, live: () => !!an };
})();
