// Odak kedisi sayfası: odadaki siyah kedi (pixel.js'teki siluet + gözler) sağ üst köşedeki ince şeritte yaşar.
// Odakta oturup imleci gözleriyle izler, arada göz kırpar, dolaşır, gerinir; imleç yaklaşınca kalp çıkarır.
// Duraklatılınca ya da 2 dk fare oynamazsa kıvrılıp uyur; molada sevinçle zıplar; süre dolunca "!" der.
// Geliş ve gidiş: sağdan yürüyerek. 12 kare/sn; tuvale piksel piksel çizilir, tam sayı ölçekle büyütülür.
(() => {
  const canvas = document.getElementById('pet');
  const native = document.createElement('canvas');
  const C = {
    body: '#121018', rim: '#4a4460', eye: '#ffd166', heart: '#ff7a9a', z: '#9aa0c8',
    bang: '#ffd166', line: 'rgba(18,16,24,.6)', shadow: 'rgba(0,0,0,.18)', halo: 'rgba(255,255,255,.3)',
  };
  // Oturan kedi (önden) ve kuyruk kareleri: odadaki kediyle aynı.
  const SIT = [
    '..k.....k..', '..kk...kk..', '..kkkkkkk..', '..kkkkkkk..', '..kkkkkkk..', '...kkkkk...',
    '..kkkkkkk..', '.kkkkkkkkk.', '.kkkkkkkkk.', 'kkkkkkkkkkk', 'kkkkkkkkkkk', '.kkkkkkkkk.',
  ];
  const HEAD = 6;
  const TAILS = [
    [[11, 11], [12, 11], [13, 10], [13, 9], [13, 8], [12, 7]],
    [[11, 11], [12, 11], [13, 10], [14, 9], [14, 8], [14, 7]],
  ];
  // Yürüyen kedi (yandan, sağa bakar; sola giderken aynalanır), iki adım karesi.
  const WALK_TOP = ['k.........k.k.', 'k.........kkkk', '.k........kkkk', '..kkkkkkkkkkkk', '..kkkkkkkkkkk.', '..kkkkkkkkkk..'];
  const LEGS = [['..k.k....k.k..', '.k...k..k...k.'], ['..kk.....kk...', '..kk.....kk...']];
  const SLEEP = ['.k.k.........', '.kkkk........', 'kkkkkkkkkk...', 'kkkkkkkkkkkk.', 'kkkkkkkkkkkkk', '.kkkkkkkkkkkk'];
  const STRETCH = ['...........k.', 'k.k.......kk.', 'kkk......kkkk', 'kkkk..kkkkkkk', '.kkkkkkkkkkk.', 'kk.......k.k.'];
  const GLYPH = {
    heart: ['hh.hh', 'hhhhh', '.hhh.', '..h..'],
    z: ['zzzz', '...z', '..z.', '.z..', 'zzzz'],
    bang: ['b', 'b', 'b', '.', 'b'],
  };

  let W = 0, H = 0, S = 4, PX = 3.2; // native boyut, cihaz pikseli/kedi pikseli, CSS pikseli/kedi pikseli
  function resize() {
    const dpr = devicePixelRatio || 1;
    S = Math.max(2, Math.round(3 * dpr));
    PX = S / dpr;
    W = Math.floor(innerWidth / PX);
    H = Math.floor(innerHeight / PX);
    native.width = W; native.height = H;
    canvas.width = W * S; canvas.height = H * S;
    canvas.style.width = `${W * PX}px`; canvas.style.height = `${H * PX}px`;
  }
  resize();
  addEventListener('resize', resize);

  let state = null;
  let cursor = { x: -999, y: -999 }, movedAt = Date.now();
  let mode = 'enter', facing = -1, x = W + 2, target = W - 20, until = 0, tick = 0;
  let blinkAt = Date.now() + 3000, hopUntil = 0, heartAt = 0, zAt = 0, leaving = false, doneSince = 0;
  const parts = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  const ground = () => H - 2;

  function mood() {
    const f = state?.focus;
    if (!f || f.phase === 'idle') return 'work';
    if (f.phase === 'done') return 'done';
    if (f.phase === 'break') return 'break';
    return f.running ? 'work' : 'paused';
  }

  // Kedinin şu anki genişliği ve merkezi (imleçle mesafe ve bakış için).
  const widthOf = () => (mode === 'walk' || mode === 'enter' || mode === 'exit' ? 14 : mode === 'sit' ? 15 : 13);
  const near = () => {
    const cx = (x + widthOf() / 2) * PX, cy = (ground() - 6) * PX;
    return Math.hypot(cursor.x - cx, cursor.y - cy) < 46;
  };

  function think(now) {
    const m = mood();
    if (leaving) { mode = 'exit'; return; }
    if (mode === 'enter' || mode === 'exit') return;
    const sleepy = m === 'paused' || now - movedAt > 120000;
    if (sleepy && mode !== 'sleep' && mode !== 'walk') { mode = 'sleep'; return; }
    if (!sleepy && mode === 'sleep') { mode = 'stretch'; until = now + 2200; return; }
    if (mode === 'sleep') return;
    if (m === 'done') {
      if (!doneSince) { doneSince = now; hopUntil = now + 2100; }
      if (mode === 'walk') mode = 'sit';
      if (mode === 'stretch' && now > until) mode = 'sit';
      return;
    }
    doneSince = 0;
    if (near() && mode !== 'stretch') { mode = 'sit'; return; }
    if (now < until) return;
    if (mode === 'walk') return; // hedefe varınca oturur (step)
    const r = Math.random();
    const roam = m === 'break' ? 0.6 : 0.4;
    if (r < roam) { mode = 'walk'; target = Math.round(rand(1, W - 15)); facing = target > x ? 1 : -1; }
    else if (r < roam + 0.15) { mode = 'stretch'; until = now + 2200; }
    else { mode = 'sit'; until = now + rand(4000, 9000); }
  }

  function step(now) {
    const speed = mood() === 'break' ? 0.7 : 0.45;
    if (mode === 'enter') {
      facing = -1; x -= speed;
      if (x <= target) { x = target; mode = 'sit'; until = now + rand(3000, 6000); }
    } else if (mode === 'exit') {
      facing = 1; x += speed * 1.3;
    } else if (mode === 'walk') {
      x += facing * speed;
      if ((facing > 0 && x >= target) || (facing < 0 && x <= target)) { x = target; mode = 'sit'; until = now + rand(4000, 9000); }
    }
    if (mode === 'stretch' && now > until) { mode = 'sit'; until = now + rand(3000, 7000); }
    // Molada arada sevinçle zıplar.
    if (mood() === 'break' && mode === 'sit' && now > hopUntil + 2500 && Math.random() < 0.02) hopUntil = now + 700;
  }

  // ── çizim ──
  let g = native.getContext('2d');
  const dot = (px, py, c) => { g.fillStyle = c; g.fillRect(px, py, 1, 1); };
  // Siyah siluet + kenarda ince ışık; dışında yarı saydam açık bir çerçeve (beyaz zeminde görünmez, koyu
  // zeminde kediyi ortaya çıkarır).
  function paint(cells) {
    for (const k of cells) {
      const [cx, cy] = k.split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cells.has(`${cx + dx},${cy + dy}`)) dot(cx + dx, cy + dy, C.halo);
    }
    for (const k of cells) {
      const [cx, cy] = k.split(',').map(Number);
      const edge = !cells.has(`${cx},${cy - 1}`) || !cells.has(`${cx - 1},${cy}`) || !cells.has(`${cx + 1},${cy}`);
      dot(cx, cy, edge ? C.rim : C.body);
    }
  }
  const cellsOf = (rows, ox, oy, flip = false) => {
    const w = Math.max(...rows.map((r) => r.length));
    const cells = new Set();
    rows.forEach((row, j) => [...row].forEach((v, i) => { if (v === 'k') cells.add(`${ox + (flip ? w - 1 - i : i)},${oy + j}`); }));
    return cells;
  };
  // Parıltı yazıları ve kalpler her zeminde görünsün diye ince koyu çerçeveyle çizilir.
  function glyph(rows, ox, oy, c, outline = true) {
    const on = new Set();
    rows.forEach((row, j) => [...row].forEach((v, i) => { if (v !== '.') on.add(`${ox + i},${oy + j}`); }));
    if (outline) {
      for (const k of on) {
        const [cx, cy] = k.split(',').map(Number);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on.has(`${cx + dx},${cy + dy}`)) dot(cx + dx, cy + dy, C.line);
      }
    }
    for (const k of on) { const [cx, cy] = k.split(',').map(Number); dot(cx, cy, c); }
  }
  function shadow(ox, w) {
    g.fillStyle = C.shadow;
    g.fillRect(Math.round(ox) + 1, ground() + 1, w - 2, 1);
  }

  function draw(now) {
    g.clearRect(0, 0, W, H);
    const gx = Math.round(x), gy = ground();
    const hop = now < hopUntil && Math.floor(now / 175) % 2 ? 2 : 0;
    const blink = now > blinkAt && now < blinkAt + 160;
    if (now > blinkAt + 160) blinkAt = now + rand(2500, 6000);
    const look = Math.max(-1, Math.min(1, Math.round((cursor.x - (gx + 5) * PX) / 60)));
    const down = cursor.y > (gy - 6) * PX ? 1 : 0;
    let head = { x: gx + 4, y: gy - 14 };

    if (mode === 'walk' || mode === 'enter' || mode === 'exit') {
      const legs = LEGS[Math.floor(tick / 3) % 2];
      const oy = gy - 7;
      shadow(gx, 14);
      paint(cellsOf([...WALK_TOP, ...legs], gx, oy, facing < 0));
      if (!blink) dot(facing > 0 ? gx + 12 : gx + 1, oy + 2, C.eye);
      head = { x: facing > 0 ? gx + 10 : gx, y: oy - 6 };
    } else if (mode === 'sleep') {
      const oy = gy - 5;
      shadow(gx, 13);
      const cells = cellsOf(SLEEP, gx, oy);
      if (Math.floor(now / 1600) % 2) for (let i = 4; i < 9; i++) cells.add(`${gx + i},${oy + 1}`); // nefes
      paint(cells);
      if (now > zAt) { zAt = now + 1700; parts.push({ g: 'z', x: gx + 2, y: oy - 6, vx: -0.05, vy: -0.12, life: 26, c: C.z }); }
      head = { x: gx, y: oy - 6 };
    } else if (mode === 'stretch') {
      const oy = gy - 5;
      shadow(gx, 13);
      paint(cellsOf(STRETCH, gx, oy));
      head = { x: gx, y: oy - 6 };
    } else {
      // Oturur: baş imlece doğru hafif döner, yakındaysa mırlar (baş iner kalkar), kuyruk sallanır.
      const oy = gy - 11 - hop;
      const purr = near() ? (Math.floor(now / 250) % 2) : 0;
      const tilt = look;
      shadow(gx, 13);
      const cells = new Set();
      SIT.forEach((row, j) => [...row].forEach((v, i) => {
        if (v !== 'k') return;
        if (j < HEAD) cells.add(`${gx + i + (j < 2 ? tilt : 0)},${oy + j + purr}`);
        else cells.add(`${gx + i},${oy + j}`);
      }));
      for (const [i, j] of TAILS[Math.floor(now / 600) % 2]) cells.add(`${gx + i},${oy + j}`);
      paint(cells);
      if (!blink) for (const ex of [4, 6]) dot(gx + ex + look, oy + 3 + down + purr, C.eye);
      head = { x: gx + 3, y: oy - 6 };
    }

    // Bitti: başının üstünde "!"; yakındaysa kalpler.
    if (mood() === 'done' && mode !== 'sleep' && mode !== 'exit') glyph(GLYPH.bang, head.x + 2, Math.max(1, head.y), C.bang);
    if (near() && mode === 'sit' && now > heartAt) { heartAt = now + 700; parts.push({ g: 'heart', x: head.x + rand(-1, 4), y: head.y + 1, vx: rand(-0.06, 0.06), vy: -0.16, life: 20, c: C.heart }); }
    if (mood() === 'break' && mode === 'sit' && now > heartAt + 2200 && Math.random() < 0.03) { heartAt = now; parts.push({ g: 'heart', x: head.x + 1, y: head.y + 1, vx: 0.04, vy: -0.15, life: 18, c: C.heart }); }
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.x += q.vx; q.y += q.vy; q.life--;
      if (q.life <= 0 || q.y < -6) { parts.splice(i, 1); continue; }
      glyph(GLYPH[q.g], Math.round(q.x), Math.round(q.y), q.c, q.g !== 'z'); // z'nin çerçevesi boşluklarını doldurur
    }

    const out = canvas.getContext('2d');
    out.imageSmoothingEnabled = false;
    out.clearRect(0, 0, canvas.width, canvas.height);
    out.drawImage(native, 0, 0, W * S, H * S);
    document.body.classList.toggle('near', near() && mode !== 'exit');
  }

  setInterval(() => {
    const now = Date.now();
    tick++;
    g = native.getContext('2d');
    think(now);
    step(now);
    draw(now);
  }, 83);

  window.masa.onState((s) => { state = s; });
  window.masa.onPetCursor((p) => {
    if (Math.abs(p.x - cursor.x) + Math.abs(p.y - cursor.y) > 2) movedAt = Date.now();
    cursor = p;
  });
  window.masa.onPetOut(() => { leaving = true; mode = 'exit'; });
  window.masa.onPetIn(() => { leaving = false; if (mode === 'exit') { mode = 'walk'; target = W - 20; facing = -1; } });
})();
