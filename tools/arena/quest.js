// Pixel kartın macera sahneleri (yüksek çözünürlük, PixelScenes.hd): Zindan keşfi, Kale savunması, Ejderha yuvası.
// Kahraman pixelfx'in iskelet karakteri (rig), yaratıklar ve efektler pixelfx'ten (MasaFx köprüsü). Karakterler ve
// yaratıklar özgündür; hiçbir oyunun karakteri değildir. arena.js içe aktarır, ui/arena.js'e birlikte derlenir.
import { createAct, createFrame, clearFrame, composite, posed, hex as phex, FONTS } from './pixelfx/src/core/index.js';
import { DUMMY_PAL } from './pixelfx/src/core/actor.js';
import { PART } from './pixelfx/src/core/rig.js';
import * as swordSlash from './pixelfx/src/fx/melee/sword-slash.js';
import * as doubleSlash from './pixelfx/src/fx/melee/double-slash.js';
import * as spinSlash from './pixelfx/src/fx/melee/spin-slash.js';
import * as thrust from './pixelfx/src/fx/melee/thrust.js';

const PS = window.PixelScenes;
if (PS) {
  const { hex, mix, clamp, rng, hash, noise, th, Buf, spr, pal, dgrad, skyCols, grade, pointLight, moon, sun, darkOf, warmOf } = PS.lib;
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  const shade = (c, k) => mix(c, BLACK, k), tint = (c, k) => mix(c, WHITE, k);

  // ── Rig boyama (arena.js'teki kostüm sisteminin küçük kopyası)
  const P = PART;
  const SIDE = (n) => [P[n + 'N'], P[n + 'F']];
  const ZONES = (o) => {
    const m = new Array(32).fill('top');
    const put = (ids, mat) => { for (const id of [].concat(ids)) if (id) m[id] = mat; };
    put(P.head, o.head); put(P.face, o.face); put(P.neck, o.neck ?? o.face); put(P.chest, o.chest); put(P.waist, o.belt); put(P.pelvis, o.pants);
    put([...SIDE('upper'), ...SIDE('elbow')], o.upper); put(SIDE('fore'), o.fore); put(SIDE('hand'), o.hand ?? o.face);
    put([...SIDE('thigh'), ...SIDE('knee')], o.pants); put(SIDE('shin'), o.shin ?? o.pants); put(SIDE('foot'), o.feet);
    return m;
  };
  const ramp = (...h) => h.map(phex);
  const TONE = new Map();
  [['A', 0], ['B', 1], ['C', 2], ['D', 3]].forEach(([k, t]) => TONE.set(phex(DUMMY_PAL[k]) >>> 0, { t }));
  [['E', 1], ['F', 2], ['G', 3]].forEach(([k, t]) => TONE.set(phex(DUMMY_PAL[k]) >>> 0, { t }));
  TONE.set(phex(DUMMY_PAL.J) >>> 0, { seam: true });
  TONE.set(phex(DUMMY_PAL.k) >>> 0, { ink: true });
  TONE.set(phex(DUMMY_PAL.m) >>> 0, { mark: true });
  const colorOf = (f, part, c) => {
    const k = TONE.get(c >>> 0);
    if (part === P.weapon || part === P.offWeapon || !k) return c;
    if (k.ink) return f.ink;
    if (k.mark) return f.mark;
    const r = f.mats[f.zones[part]] || f.mats[Object.keys(f.mats)[0]];
    return k.seam ? r[3] : r[k.t];
  };
  // Kâşif: yeşil kukuletalı, deri zırhlı, kılıçlı.
  const HERO = {
    ink: phex('#0e0c0a') >>> 0, mark: phex('#ffd060') >>> 0, eye: phex('#1a120c') >>> 0,
    mats: { hood: ramp('#5aa05a', '#3e7a42', '#2a5a30', '#163a1c'), skin: ramp('#f2c39a', '#d99a72', '#b06f4e', '#7a4632'), leather: ramp('#a8744a', '#83552f', '#5e3a20', '#3a2214'), belt: ramp('#e8c060', '#b8902e', '#7a5c18', '#4a360c'), pants: ramp('#5a5a6a', '#42424e', '#2c2c36', '#18181e'), boots: ramp('#6a4a32', '#4a3222', '#2e1e14', '#18100a') },
  };
  HERO.zones = ZONES({ head: 'hood', face: 'skin', neck: 'hood', chest: 'leather', belt: 'belt', pants: 'pants', upper: 'hood', fore: 'leather', hand: 'skin', feet: 'boots' });
  const MOVES = [swordSlash, doubleSlash, spinSlash, thrust];
  const GUARD = swordSlash.act.poses[0][1];

  // Rig'i F çerçevesine boyar (x: ayak ortası, y: zemin).
  function paintRig(F, W, H, look, q, x, y, flip, flash) {
    const r = posed(q);
    const X = Math.round(x), Y = Math.round(y + (q.y ?? 0)), ox = Math.round(q.x ?? 0) * (flip ? -1 : 1);
    let ex = -99, ey = 99;
    for (let i = 0; i < r.n; i++) if (r.part[i] === P.face && !r.ink[i]) { if (r.ys[i] < ey || (r.ys[i] === ey && r.xs[i] > ex)) { ey = r.ys[i]; ex = r.xs[i]; } }
    for (let i = 0; i < r.n; i++) {
      const lx = r.xs[i], px = X + ox + (flip ? -lx - 1 : lx), py = Y + r.ys[i];
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      F.color[py * W + px] = flash && !r.ink[i] ? 0xffffffff : colorOf(look, r.part[i], r.color[i]);
    }
    if (ex > -99 && !flash) { const px = X + ox + (flip ? -(ex - 1) - 1 : ex - 1), py = Y + ey + 2; if (px >= 0 && py >= 0 && px < W && py < H) F.color[py * W + px] = look.eye; }
  }
  // pixelfx yazı tipleri (mini, big) ile HUD yazısı.
  function glyphs(B, str, font, x, y, c, outline) {
    const Fn = FONTS[font];
    const each = (fn) => {
      let cx = x;
      for (const ch of String(str)) {
        const g = Fn.glyphs[ch] ?? Fn.glyphs[ch.toUpperCase()];
        if (!g) { cx += Fn.space + Fn.gap; continue; }
        for (let r = 0; r < Fn.h; r++) for (let k = 0; k < g.w; k++) if (g.rows[r][k]) fn(cx + k, y + r, r);
        cx += g.w + Fn.gap;
      }
      return cx - x - Fn.gap;
    };
    if (outline) each((px, py) => { for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) B.set(px + dx, py + dy, [16, 10, 18]); });
    return each((px, py, r) => B.set(px, py, typeof c === 'function' ? c(r, Fn.h) : c));
  }
  const widthOf = (str, font) => { const Fn = FONTS[font]; let w = 0; for (const ch of String(str)) { const g = Fn.glyphs[ch] ?? Fn.glyphs[ch.toUpperCase()]; w += (g ? g.w : Fn.space) + Fn.gap; } return w - Fn.gap; };
  const gold = (r, h) => (r < h / 2 ? [255, 236, 140] : [255, 150, 40]);
  // pixelfx efekti (MasaFx): sahnede canlı tutulan tek örnek.
  function fxOf(name, seed) {
    const f = window.MasaFx?.make(name, { seed });
    return f ? { f, last: 0 } : null;
  }
  function paintFx(o, B, x, y, k, s, now) {
    if (!o) return;
    o.f.update(o.last ? Math.min(0.1, (now - o.last) / 1000) : 0);
    o.last = now;
    o.f.paint(B, x, y, k, s);
  }
  const burst = (name, x, y, scale) => window.MasaFx?.burst(name, x, y, { scale });
  // Saat kutusu (HUD ortasında, arenadaki gibi).
  function hudClock(B, now, W) {
    const d = new Date(now), t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const tw = widthOf(t, 'mini'), cx = Math.round(W / 2);
    for (let y = 0; y < 9; y++) for (let x = -2; x < tw + 2; x++) B.set(cx - Math.round(tw / 2) + x, y + 1, y === 0 || y === 8 ? [60, 46, 70] : [20, 14, 26]);
    glyphs(B, t, 'mini', cx - Math.round(tw / 2), 3, [255, 214, 120]);
  }
  // Sol üstte kartın ayar düğmesi var: HUD yazıları onun sağından başlar.
  const HUD_X = 30;
  function coinIcon(B, x, y) { spr(B, ['.yy.', 'yYyy', 'yyyd', '.dd.'], x, y, pal({ y: '#ffd040', Y: '#fff4b0', d: '#b88a20' })); }

  // ════════════════════════════════════════════════════════════════════════════════════
  // ZİNDAN KEŞFİ: kâşif meşaleli taş koridorlarda sağa doğru ilerler. Karşısına yaratıklar (balçık, yarasa, hayalet,
  // uçan kafatası) çıkar, kılıcıyla yener; sandık açar, altın toplar; dikenli tuzağın üstünden atlar. Bugün her
  // tamamlanan odak turu bir kat aşağı iner (merdiven + "KAT n"). Tıklayınca sıradaki vuruş dönen kılıç olur.
  // ════════════════════════════════════════════════════════════════════════════════════
  const CRITTERS = [{ name: 'slime', s: 2, fly: false, hp: 2, oy: 0 }, { name: 'bat', s: 2, fly: true, hp: 1, oy: -30 }, { name: 'ghost', s: 2, fly: true, hp: 2, oy: -8 }, { name: 'flyingSkull', s: 2, fly: true, hp: 2, oy: -26 }, { name: 'eyeball', s: 2, fly: true, hp: 3, oy: -24 }];
  function zindan(kit) {
    let W = 0, H = 0, B = null, F = null, U = null, last = 0, env = null;
    const R = rng(666);
    let cam = 0, hero = null, act = null, ev = [], nextEv = 140, goldN = 0, floor = 1, seenDone = -1, banner = null, torches = new Map(), fade = 0, special = false, pops = [];
    const floorY = () => H - Math.round(H * 0.1);
    const HX = () => Math.round(W * 0.3);
    function say(text, life = 1.4) { banner = { text, t: 0, life }; }

    function wall(now, dark) {
      const t = now / 1000, fy = floorY();
      const base = [hex('#3a3440'), hex('#46404e'), hex('#524a5a'), hex('#2a2430')];
      const bw = 16, bh = 8;
      for (let y = 0; y < fy; y++) {
        const row = Math.floor(y / bh), off = row % 2 ? bw / 2 : 0;
        for (let x = 0; x < W; x++) {
          const wx = x + cam * 0.85, bx = Math.floor((wx + off) / bw), jx = (wx + off) % bw | 0, jy = y % bh;
          const h0 = hash(bx * 31 + row * 977 + floor * 13);
          let c = base[h0 < 0.3 ? 0 : h0 < 0.8 ? 1 : 2];
          if (jx === 0 || jy === 0) c = base[3];
          else if (jy === 1) c = tint(c, 0.08);
          else if (jy === bh - 1) c = shade(c, 0.15);
          if (h0 > 0.93 && jy > 2 && jx > 3 && jx < 8) c = mix(c, hex('#4a6a3a'), 0.5); // yosun
          B.set(x, y, c);
        }
      }
      // kemerli kapılar ve zincirler (dünya koordinatında)
      for (let gx = Math.floor((cam * 0.85) / 150) * 150; gx < cam * 0.85 + W + 150; gx += 150) {
        const x0 = Math.round(gx - cam * 0.85) + 60, ah = Math.round(H * 0.42), aw = 26;
        for (let y = fy - ah; y < fy; y++) for (let x = 0; x < aw; x++) {
          const ay = fy - ah + 13 - Math.sqrt(Math.max(0, 169 - (x - 13) ** 2));
          if (y >= ay) B.set(x0 + x, y, y > ay + 1 && x > 0 && x < aw - 1 ? hex('#100c14') : hex('#6a6070'));
        }
        if (hash(gx) < 0.5) for (let j = 0; j < 16; j++) B.set(x0 - 18 + (j % 2), 2 + j, hex('#8a8a92'));
        if (hash(gx * 3) < 0.6) { const sx = x0 + 40; for (let j = 0; j < 14; j++) for (let i = 0; i < 9; i++) B.set(sx + i, 10 + j, j > 11 ? (i % 2 ? hex('#a02828') : BLACK) : i === 0 || i === 8 ? hex('#7a1a1a') : hex('#a83030')); for (let i = 3; i < 6; i++) B.set(sx + i, 15, hex('#e8c060')); }
      }
      // zemin: döşeme taşları
      for (let y = fy; y < H; y++) for (let x = 0; x < W; x++) {
        const wx = x + cam, tile = Math.floor(wx / 20), jx = Math.floor(wx) % 20;
        let c = hash(tile * 7 + floor) < 0.5 ? hex('#5a5260') : hex('#4e4656');
        if (jx === 0 || y === fy) c = hex('#2a2430'); else if (y === fy + 1) c = hex('#7a7080');
        B.set(x, y, c);
      }
      grade(B, 0.45, 0);
      // meşaleler: duvarda, her 75 px'te bir; pixelfx torch
      const lights = [];
      for (let gx = Math.floor((cam * 0.85) / 75) * 75; gx < cam * 0.85 + W + 75; gx += 75) {
        const x = Math.round(gx - cam * 0.85) + 20, y = Math.round(H * 0.42);
        let tch = torches.get(gx);
        if (!tch) { tch = fxOf('torch', 1 + (gx % 97)); torches.set(gx, tch); }
        lights.push([x, y]);
        if (tch) paintFx(tch, B, x, y + 8, 1, 3, now);
        else { B.set(x, y, hex('#ffb040')); B.set(x, y - 1, hex('#fff0a0')); }
      }
      for (const [x, y] of lights) pointLight(B, x, y, 46, hex('#ff9a40'), 0.85 + Math.sin(t * 9 + x) * 0.08, 0.8);
      if (torches.size > 30) for (const k of [...torches.keys()].slice(0, 10)) torches.delete(k);
    }
    function spawn() {
      const x = cam + W + 20;
      const done = env?.state?.focus?.today?.count ?? 0;
      if (seenDone >= 0 && done > seenDone) { ev.push({ kind: 'stairs', x }); seenDone = done; return; }
      seenDone = done;
      const roll = R();
      if (roll < 0.5) { const c = CRITTERS[Math.floor(R() * CRITTERS.length)]; ev.push({ kind: 'mob', x, c, hp: c.hp, fx: fxOf(c.name, 1 + Math.floor(R() * 99)), flash: 0 }); }
      else if (roll < 0.75) ev.push({ kind: 'chest', x });
      else ev.push({ kind: 'trap', x });
    }
    function startAct(target) {
      const mod = special ? spinSlash : MOVES[Math.floor(R() * MOVES.length)];
      special = false;
      act = createAct(mod, { x: HX(), y: floorY(), flip: false, seed: 1 + Math.floor(R() * 999) });
      act.end = Math.max(...(mod.act?.poses || [[0]]).map((p) => p[0]));
      act.onHit = () => {
        if (!target || target.dead) return;
        target.hp--; target.flash = 0.15;
        burst('hitSpark', Math.round(target.x - cam), floorY() + target.c.oy - 14, 3);
        if (target.hp <= 0) {
          target.dead = true;
          burst('poof', Math.round(target.x - cam), floorY() + target.c.oy - 6, 3);
          const g = 3 + Math.floor(R() * 6); goldN += g; pops.push({ text: `+${g}`, x: target.x - cam, y: floorY() - 40, t: 0 });
        }
      };
      act.target = target;
    }
    function update(dt, now) {
      if (banner) { banner.t += dt; if (banner.t > banner.life) banner = null; }
      for (const p of pops) p.t += dt;
      pops = pops.filter((p) => p.t < 1.2);
      for (const e of ev) if (e.flash > 0) e.flash -= dt;
      if (fade > 0) { fade -= dt; if (fade <= 0.6 && fade + dt > 0.6) { floor++; cam += 200; ev = []; say(`KAT ${floor}`, 1.8); } return; }
      if (act) {
        act.update(dt);
        if (act.t >= act.end || act.done()) {
          const tgt = act.target; act = null;
          if (tgt && !tgt.dead) startAct(tgt);
        }
        return;
      }
      // en yakın olay
      const e = ev.filter((q) => !q.dead && !q.done).sort((a, b) => a.x - b.x)[0];
      const gap = e ? e.x - (cam + HX()) : 999;
      if (e && e.kind === 'mob' && gap < 34) { startAct(e); return; }
      if (e && e.kind === 'chest' && gap < 22) {
        if (!e.open) { e.open = fxOf('chestOpen', 3); e.t = 0; }
        e.t += dt;
        if (e.t > 3.2) { e.done = true; const g = 10 + Math.floor(R() * 20); goldN += g; pops.push({ text: `+${g}`, x: e.x - cam, y: floorY() - 46, t: 0 }); }
        hero.mode = 'idle';
        return;
      }
      if (e && e.kind === 'stairs' && gap < 6) { e.done = true; fade = 1.2; return; }
      if (e && e.kind === 'trap') {
        if (gap < 30 && !e.up) e.up = 0.01;
        if (e.up) e.up = Math.min(1, e.up + dt * 4);
        if (gap < 26 && gap > -20) hero.jump = Math.sin(clamp((26 - gap) / 46) * Math.PI) * 18;
        else hero.jump = 0;
        if (gap < -24) e.done = true;
      } else hero.jump = 0;
      const sp = 26;
      cam += sp * dt; hero.walked += sp * dt; hero.mode = 'walk';
      if (cam > nextEv) { spawn(); nextEv = cam + 110 + R() * 90; }
      ev = ev.filter((q) => q.x - cam > -60);
    }
    function heroPose() {
      if (act) { const q = act.pose || GUARD; return q.weapon ? q : { ...q, weapon: 'sword', sa: q.sa ?? -1.2 }; }
      const g = GUARD, b = Math.floor(hero.t * 2.4) & 1;
      if (hero.mode === 'walk' && !hero.jump) { const s = Math.floor(hero.walked / 3) & 1 ? 1 : -1; return { ...g, ffx: (g.ffx ?? 7) + s * 3, fbx: (g.fbx ?? -7) - s * 3, crouch: (g.crouch ?? 3) + (s > 0 ? 1 : 0) }; }
      if (hero.jump) return { ...g, crouch: 6, ffx: 4, fbx: -4 };
      return { ...g, crouch: (g.crouch ?? 3) + b };
    }
    function draw(ctx) {
      const { now } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); F = createFrame(W, H); U = new Uint32Array(B.d.buffer); }
      env = ctx;
      if (!hero) { hero = { t: 0, walked: 0, mode: 'walk', jump: 0 }; say(`KAT ${floor}`, 1.6); }
      const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0;
      last = now; hero.t += dt;
      update(dt, now);
      wall(now, darkOf(ctx.c));
      const fy = floorY();
      // olaylar
      for (const e of ev) {
        const x = Math.round(e.x - cam);
        if (x < -50 || x > W + 50) continue;
        if (e.kind === 'mob' && !e.dead) {
          const bob = e.c.fly ? Math.round(Math.sin(now / 300 + e.x) * 3) : 0;
          if (e.fx && !(e.flash > 0 && Math.floor(now / 50) % 2)) paintFx(e.fx, B, x, fy + e.c.oy + bob, 0.9, e.c.s, now);
          for (let i = -6; i <= 6; i++) B.blend(x + i, fy + 1, BLACK, 0.3);
        } else if (e.kind === 'chest') {
          if (e.open) paintFx(e.open, B, x, fy + 1, 1, 3, now);
          else spr(B, ['.kkkkkkkk.', 'kbbbbbbbbk', 'kbyybbyybk', 'kkkkyykkkk', 'kbbbyybbbk', 'kbbbbbbbbk', 'kkkkkkkkkk'], x - 5, fy - 7, pal({ k: '#3a2210', b: '#9a6030', y: '#e8c040' }));
        } else if (e.kind === 'trap') {
          const up = Math.round((e.up || 0) * 5);
          for (let i = -10; i <= 10; i++) { B.set(x + i, fy, hex('#2a2430')); if (up && i % 3 === 0) for (let j = 1; j <= up; j++) B.set(x + i, fy - j, j === up ? hex('#e8e8f0') : hex('#9a9aa8')); }
        } else if (e.kind === 'stairs' && !e.done) {
          for (let s = 0; s < 5; s++) for (let i = 0; i < 26 - s * 4; i++) for (let j = 0; j < 2; j++) B.set(x + s * 4 + i, fy + 1 + s * 2 + j, s % 2 ? hex('#3a3440') : hex('#5a5260'));
          for (let j = 0; j < 14; j++) for (let i = 0; i < 26; i++) B.blend(x + i, fy - 14 + j, hex('#000000'), 0.15);
        }
      }
      // kahraman
      clearFrame(F);
      const sh = act ? act.shake : [0, 0];
      F.ox = -sh[0]; F.oy = -sh[1];
      if (act && act.t >= 0) act.fx.draw(F, 'back');
      for (let i = -8; i <= 8; i++) { const px = HX() + i; if (px >= 0 && px < W) { const k = (fy + 1) * W + px; if (fy + 1 < H) F.color[k] = (F.color[k] & 0xffffff) | (110 << 24); } }
      paintRig(F, W, H, HERO, heroPose(), HX() + sh[0], fy - Math.round(hero.jump) + sh[1], false, false);
      if (act && act.t >= 0) act.fx.draw(F, 'front');
      composite(F, B.d, U, 0.9);
      // geçiş: merdivenden inince karar
      if (fade > 0) { const a = fade > 0.6 ? (1.2 - fade) / 0.6 : fade / 0.6; for (let i = 0; i < B.d.length; i += 4) { B.d[i] *= 1 - a; B.d[i + 1] *= 1 - a; B.d[i + 2] *= 1 - a; } }
      // HUD: kat, altın, saat, yazılar
      glyphs(B, `KAT ${floor}`, 'mini', HUD_X, 3, [244, 240, 255], true);
      coinIcon(B, W - 60, 3); glyphs(B, String(goldN), 'mini', W - 54, 3, [255, 214, 90], true);
      hudClock(B, now, W);
      for (const p of pops) glyphs(B, p.text, 'mini', Math.round(p.x), Math.round(p.y - p.t * 14), [255, 220, 90], true);
      if (banner) { const font = widthOf(banner.text, 'big') < W - 8 ? 'big' : 'mini', w = widthOf(banner.text, font); glyphs(B, banner.text, font, Math.round(W / 2 - w / 2), Math.round(H * 0.28), banner.t < 0.08 ? WHITE : gold, true); }
      return B;
    }
    function click() { special = true; }
    return { draw, click, fps: 24, title: 'Zindan keşfi: bugün her odak turu bir kat aşağı · tıkla: sıradaki vuruş dönen kılıç' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // KALE SAVUNMASI: soldaki kalenin burçlarından okçular, surdan top atar; sağdan dalga dalga balçıklar, yarasalar,
  // uçan kafatasları gelir. Okçu sayısı bütün odak turlarınla artar. Dalga temizlenince yenisi, "DALGA n".
  // Gök gerçek saat ve hava. Tıklayınca o noktaya yıldırım düşer.
  // ════════════════════════════════════════════════════════════════════════════════════
  const FOES = [{ name: 'slime', s: 2, fly: false, hp: 2, sp: 9, oy: 0 }, { name: 'bat', s: 2, fly: true, hp: 1, sp: 16, oy: -40 }, { name: 'flyingSkull', s: 2, fly: true, hp: 2, sp: 12, oy: -30 }, { name: 'ghost', s: 2, fly: true, hp: 2, sp: 10, oy: -12 }];
  function kale(kit) {
    let W = 0, H = 0, B = null, bg = null, bgKey = '', last = 0;
    const R = rng(1071);
    let foes = [], arrows = [], balls = [], wave = 0, waveLeft = 0, nextSpawn = 0, banner = null, kills = 0;
    const groundY = () => Math.round(H * 0.84);
    const wallX = () => Math.round(W * 0.26);
    function say(text, life = 1.6) { banner = { text, t: 0, life }; }
    function build(ctx) {
      bg = Buf(W, H);
      const u = H / 100, gy = groundY(), dark = darkOf(ctx.c);
      dgrad(bg, 0, W - 1, 0, gy, skyCols(ctx.sky), true, true);
      for (const [yy, col, k, s, hz] of [[0.56, '#5a7a8e', 0.02, 2, 0.45], [0.68, '#3a6a3e', 0.035, 5, 0.12]]) {
        const c = mix(hex(col), ctx.sky[1], hz);
        for (let x = 0; x < W; x++) {
          const top = Math.round(H * yy - noise(x * k, s) * 12 * u);
          for (let y = top; y < gy; y++) bg.set(x, y, y === top ? tint(c, 0.18) : (y - top) / (gy - top) > 0.55 + th(x, y) * 0.4 ? shade(c, 0.12) : c);
          if (hz < 0.2 && hash(x * 7) < 0.16) { const h = Math.round((3 + hash(x) * 4) * u); for (let j = 0; j < h; j++) for (let q = -Math.round((h - j) * 0.3); q <= Math.round((h - j) * 0.3); q++) bg.set(x + q, top - j + 1, q < 0 ? hex('#2e5a32') : hex('#244a28')); }
        }
      }
      for (let y = gy; y < H; y++) for (let x = 0; x < W; x++) bg.set(x, y, y === gy ? hex('#7ab04a') : y < gy + 3 ? hex('#5a9a3a') : hash(x * 3 + y * 7) < 0.1 ? hex('#4a7a2a') : hex('#4a8a32'));
      for (let x = wallX(); x < W; x++) { const y = gy + 4 + Math.round(Math.sin(x * 0.05) * 1.5); for (let j = 0; j < 4; j++) bg.set(x, y + j, hex('#a8906a')); }
      // kale: sur, mazgallar, iki kule, konik çatılar, bayraklar, kapı
      const stone = [hex('#8a8a92'), hex('#9a9aa2'), hex('#6a6a74'), hex('#4a4a54')];
      const blocks = (x0, x1, top) => { for (let y = top; y < gy; y++) for (let x = x0; x <= x1; x++) { const row = Math.floor((y - top) / 5), off = row % 2 ? 4 : 0, jx = (x - x0 + off) % 8, jy = (y - top) % 5; bg.set(x, y, jx === 0 || jy === 0 ? stone[3] : x === x1 ? stone[2] : hash(Math.floor((x + off) / 8) * 13 + row * 7) < 0.3 ? stone[0] : stone[1]); } };
      const wx = wallX(), wt = Math.round(H * 0.46);
      blocks(0, wx, wt);
      for (let x = 0; x <= wx; x += 6) for (let j = 1; j <= 4; j++) for (let i = 0; i < 4; i++) bg.set(x + i, wt - j, i === 3 ? stone[2] : stone[1]);
      const towers = [Math.round(wx * 0.15), Math.round(wx * 0.75)];
      G.towers = [];
      for (const tx of towers) {
        const tw = Math.round(14 * u), tt = Math.round(H * 0.22);
        blocks(tx - tw / 2, tx + tw / 2, tt);
        for (let j = 0; j < Math.round(12 * u); j++) for (let i = -tw / 2 - 2 + j * 0.7; i <= tw / 2 + 2 - j * 0.7; i++) bg.set(Math.round(tx + i), tt - 1 - j, (Math.round(i) + j) % 3 === 0 ? hex('#7a2a24') : hex('#a83a2e'));
        const fy = tt - Math.round(12 * u);
        for (let j = 0; j < 8; j++) bg.set(tx, fy - j, hex('#3a3a3a'));
        for (let j = 0; j < 4; j++) for (let i = 1; i <= 7 - j; i++) bg.set(tx + i, fy - 7 + j, hex('#3a6ad8'));
        for (let j = 0; j < 4; j++) bg.set(Math.round(tx), tt + 6 + j, hex('#1a1a22'));
        G.towers.push([tx, tt - 1]);
      }
      for (let y = gy - Math.round(14 * u); y < gy; y++) for (let x = wx - Math.round(10 * u); x < wx - 2; x++) { const cx = wx - Math.round(6 * u) - 1, top = gy - Math.round(14 * u) + 4 - Math.sqrt(Math.max(0, 16 - (x - cx) ** 2)); if (y > top) bg.set(x, y, (x - cx) % 2 ? hex('#5a3a22') : hex('#6a4a2a')); }
      bg.dark = dark;
    }
    const G = {};
    function spawnFoe() {
      const f = FOES[Math.min(FOES.length - 1, Math.floor(R() * Math.min(FOES.length, 1 + wave / 2)))];
      foes.push({ f, x: W + 20, hp: f.hp + Math.floor(wave / 4), fx: fxOf(f.name, 1 + Math.floor(R() * 99)), flash: 0, ph: R() * 9 });
    }
    function update(dt, now, ctx) {
      if (banner) { banner.t += dt; if (banner.t > banner.life) banner = null; }
      const lvl = Math.min(9, 1 + Math.floor(Math.sqrt(Math.max(0, ctx.state?.focusTotal?.count ?? 0) / 2)));
      if (waveLeft <= 0 && !foes.length) { wave++; waveLeft = 4 + wave * 2; say(`DALGA ${wave}`); nextSpawn = now + 1800; }
      if (waveLeft > 0 && now > nextSpawn) { spawnFoe(); waveLeft--; nextSpawn = now + 900 + R() * 1400; }
      for (const f of foes) { f.x -= f.f.sp * dt; if (f.flash > 0) f.flash -= dt; if (f.x < wallX() + 8) { f.dead = true; burst('poof', Math.round(f.x), groundY() + f.f.oy - 6, 3); } }
      // okçular: kule başına bir, seviye arttıkça sur üstüne de
      const archers = G.towers ? [...G.towers.map(([x, y]) => [x, y - 2]), ...Array.from({ length: Math.min(3, Math.floor(lvl / 2)) }, (_, i) => [Math.round(wallX() * (0.3 + i * 0.18)), Math.round(H * 0.46) - 5])] : [];
      G.archers = archers;
      for (const [i, [ax, ay]] of archers.entries()) {
        if (hash(i * 7 + Math.floor(now / 1300)) < 0.5 || ((now / 1300) | 0) === (G['a' + i] | 0)) continue;
        G['a' + i] = (now / 1300) | 0;
        const target = foes.filter((f) => !f.dead && f.x < W - 10).sort((a, b) => a.x - b.x)[0];
        if (!target) continue;
        const tx = target.x - target.f.sp * 0.9, ty = groundY() + target.f.oy - 10, T = 0.9;
        arrows.push({ x: ax, y: ay, vx: (tx - ax) / T, vy: (ty - ay) / T - 0.5 * 60 * T, t: 0, target });
      }
      // top: yerdeki düşmana
      if (Math.floor(now / 4200) !== G.ball) {
        G.ball = Math.floor(now / 4200);
        const g = foes.filter((f) => !f.dead && !f.f.fly).sort((a, b) => a.x - b.x)[0];
        if (g) { const sx = wallX() - 4, sy = Math.round(H * 0.46) - 3, T = 1.2; balls.push({ x: sx, y: sy, vx: (g.x - g.f.sp * T - sx) / T, vy: (groundY() - 4 - sy) / T - 0.5 * 60 * T, t: 0 }); burst('smallExplosion', sx + 2, sy, 10); }
      }
      for (const a of arrows) {
        a.t += dt; a.vy += 60 * dt; a.x += a.vx * dt; a.y += a.vy * dt;
        for (const f of foes) if (!f.dead && Math.abs(f.x - a.x) < 7 && Math.abs(groundY() + f.f.oy - 10 - a.y) < 9) { a.hit = true; hitFoe(f, 1); break; }
        if (a.y > groundY()) a.hit = true;
      }
      arrows = arrows.filter((a) => !a.hit && a.t < 3);
      for (const b of balls) {
        b.t += dt; b.vy += 60 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y >= groundY() - 2) { b.hit = true; burst('smallExplosion', Math.round(b.x), groundY(), 5); for (const f of foes) if (!f.dead && Math.abs(f.x - b.x) < 18 && !f.f.fly) hitFoe(f, 3); }
      }
      balls = balls.filter((b) => !b.hit);
      foes = foes.filter((f) => !f.dead);
    }
    function hitFoe(f, dmg) {
      f.hp -= dmg; f.flash = 0.15;
      if (f.hp <= 0 && !f.dead) { f.dead = true; kills++; burst('poof', Math.round(f.x), groundY() + f.f.oy - 6, 3); }
    }
    function draw(ctx) {
      const { now } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); bgKey = ''; }
      const k = [W, H, Math.round(ctx.c * 4), ctx.kind].join('|');
      const dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      if (k !== bgKey) { bgKey = k; build(ctx); grade(bg, dark, warm); }
      const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0;
      last = now;
      update(dt, now, ctx);
      B.d.set(bg.d); B.m.set(bg.m);
      const u = H / 100;
      if (ctx.night) moon(B, Math.round(W * 0.8), Math.round(H * 0.14), Math.round(3.5 * u), ctx.moon, ctx.sky[0]);
      else if (ctx.kind === 'clear' || ctx.kind === 'part') sun(B, Math.round(W * 0.7), Math.round(H * 0.16), Math.round(4 * u), hex('#fff4c8'), hex('#ffd98a'));
      // okçular
      for (const [ax, ay] of G.archers || []) spr(B, ['.h.', 'hsh', 'gGg', 'gGg', '.p.'], ax - 1, ay - 5, pal({ h: '#5a3a22', s: '#f0c8a0', g: '#3a7a3a', G: '#2a5a2a', p: '#3a3a3a' }));
      for (const f of foes) {
        const bob = f.f.fly ? Math.round(Math.sin(now / 280 + f.ph) * 3) : 0;
        if (f.fx && !(f.flash > 0 && Math.floor(now / 50) % 2)) paintFx(f.fx, B, Math.round(f.x), groundY() + f.f.oy + bob, 0.9, f.f.s, now);
        if (!f.f.fly) for (let i = -4; i <= 4; i++) B.blend(Math.round(f.x) + i, groundY() + 1, BLACK, 0.3);
      }
      for (const a of arrows) { const n = Math.hypot(a.vx, a.vy) || 1, dx = a.vx / n, dy = a.vy / n; for (let i = 0; i < 6; i++) B.set(a.x - dx * i, a.y - dy * i, i === 0 ? hex('#e8e8f0') : i > 4 ? hex('#f4f4f4') : hex('#8a6a3a')); }
      for (const b of balls) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i * i + j * j < 2) B.set(b.x + i, b.y + j, i + j < 0 ? hex('#6a6a72') : hex('#2a2a32'));
      if (dark > 0.4) for (const [tx, ty] of G.towers || []) pointLight(B, tx, ty + 10, 20, hex('#ffb060'), dark * 0.8);
      // HUD
      glyphs(B, `DALGA ${wave}`, 'mini', HUD_X, 3, [244, 240, 255], true);
      const ks = String(kills);
      glyphs(B, ks, 'mini', W - 8 - widthOf(ks, 'mini'), 3, [255, 214, 90], true);
      spr(B, ['k...k', '.k.k.', '..k..', '.k.k.', 'k...k'], W - 15 - widthOf(ks, 'mini'), 3, pal({ k: '#ff6a5a' }));
      hudClock(B, now, W);
      if (banner) { const w = widthOf(banner.text, 'big'); glyphs(B, banner.text, 'big', Math.round(W / 2 - w / 2), Math.round(H * 0.24), banner.t < 0.08 ? WHITE : gold, true); }
      return B;
    }
    function click(nx, ny) {
      burst('lightningStrike', nx, groundY(), 3);
      for (const f of foes) if (Math.abs(f.x - nx) < 18) hitFoe(f, 5);
    }
    return { draw, click, fps: 24, title: 'Kale savunması: okçu sayısı odak turlarınla artar · tıkla: yıldırım düşür' };
  }

  // ════════════════════════════════════════════════════════════════════════════════════
  // EJDERHA YUVASI: mağarada altın yığınının üstünde kıvrılmış uyuyan kızıl ejderha; nefesiyle burnundan duman.
  // Sağdaki mağara ağzından hırsızlar sinsice girer, altın kapar; ejderha uyanırsa gözünü açar, başını kaldırır, ateş
  // püskürtür (pixelfx), hırsızlar kaçar. Yığın bütün odak turlarınla büyür. Odak turu sürerken ejderha uyanık nöbet
  // tutar, hırsız gelmez. Tıklayınca ejderha uyanır ve ateş püskürtür.
  // ════════════════════════════════════════════════════════════════════════════════════
  function ejderha(kit) {
    let W = 0, H = 0, B = null, bg = null, bgKey = '', last = 0;
    const R = rng(1453);
    let roared = false, thieves = [], nextThief = 0, wake = 0, breath = null, breathT = 0, roar = 0, sparkle = [], torches = [], banner = null, stolen = 0, lastFocus = false;
    const groundY = () => Math.round(H * 0.88);
    function say(text, life = 1.4) { banner = { text, t: 0, life }; }
    function build(ctx, n) {
      bg = Buf(W, H);
      const u = H / 100, gy = groundY();
      // mağara duvarı: koyu kaya, sarkıtlar, sağda ağız (dışarısı gök)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = noise(x * 0.05 + y * 0.02, 3) * 0.6 + noise(y * 0.08 - x * 0.01, 7) * 0.4;
        bg.set(x, y, v > 0.62 ? hex('#3a3040') : v > 0.4 ? hex('#2e2634') : hex('#241c28'));
      }
      const mx = Math.round(W * 0.86), my = Math.round(H * 0.56), mrx = Math.round(W * 0.1), mry = Math.round(H * 0.34);
      const sky = skyCols(ctx.sky);
      for (let y = my - mry; y < gy; y++) for (let x = mx - mrx; x < mx + mrx; x++) {
        const d = ((x - mx) / mrx) ** 2 + ((y - my) / mry) ** 2;
        if (d < 1 + noise(x * 0.3 + y * 0.2, 5) * 0.25 - 0.12) bg.sky(x, y, sky[Math.min(3, Math.floor(((y - (my - mry)) / (mry * 2)) * 4 + th(x, y) * 0.9))]);
      }
      for (let x = mx - mrx; x < mx + mrx; x++) { const top = Math.round(gy - 8 * u - noise(x * 0.2, 9) * 6 * u); for (let y = top; y < gy; y++) if (bg.m[y * W + x]) bg.set(x, y, mix(hex('#1a2a2a'), ctx.sky[1], 0.3)); }
      for (let i = 0; i < 18; i++) { const x = Math.round(hash(i * 13) * W), len = Math.round((4 + hash(i * 7) * 10) * u); for (let j = 0; j < len; j++) for (let q = -Math.round((len - j) / 5); q <= Math.round((len - j) / 5); q++) if (!bg.m[j * W + x + q]) bg.set(x + q, j, q < 0 ? hex('#4a4050') : hex('#342a3a')); }
      for (let y = gy; y < H; y++) for (let x = 0; x < W; x++) bg.set(x, y, y === gy ? hex('#5a4a52') : hash(x * 7 + y) < 0.1 ? hex('#3a3038') : hex('#46383e'));
      // altın yığını: büyüklüğü odak turlarıyla
      const k = clamp(0.45 + Math.sqrt(n) / 14, 0.45, 1), px = Math.round(W * 0.36), pw = Math.round(W * 0.3 * k), ph = Math.round(H * 0.3 * k);
      G.pile = { x: px, w: pw, h: ph };
      for (let x = -pw; x <= pw; x++) {
        const top = Math.round(gy - ph * Math.cos((x / pw) * Math.PI / 2) ** 1.4 - noise(x * 0.3, 2) * 2);
        for (let y = top; y < gy; y++) {
          const h0 = hash((px + x) * 31 + y * 17);
          let c = h0 < 0.3 ? hex('#ffd040') : h0 < 0.6 ? hex('#e8a820') : h0 < 0.85 ? hex('#b87818') : hex('#fff0a0');
          if (h0 > 0.985) c = [hex('#e83a5a'), hex('#3ac8e8'), hex('#5ae85a')][Math.floor(h0 * 1000) % 3];
          bg.set(px + x, y, y === top ? hex('#fff4b0') : c);
          if (h0 > 0.96 && y < gy - 2) sparkle.push([px + x, y]);
        }
      }
      if (sparkle.length > 60) sparkle = sparkle.slice(0, 60);
      // kadeh, kılıç, kalkan yığında
      spr(bg, ['y.y', 'yyy', '.y.', 'yyy'], px - Math.round(pw * 0.5), gy - Math.round(ph * 0.45), pal({ y: '#ffe060' }));
      for (let j = 0; j < 12; j++) bg.set(px + Math.round(pw * 0.6) + Math.floor(j / 4), gy - Math.round(ph * 0.3) - j, j < 3 ? hex('#8a5a2a') : hex('#d8dce8'));
      torches = [[Math.round(W * 0.06), Math.round(H * 0.4)], [Math.round(W * 0.66), Math.round(H * 0.34)]].map(([x, y], i) => ({ x, y, fx: fxOf('torch', 4 + i) }));
    }
    const G = {};
    // Ejderha: yığının üstünde kıvrık gövde, katlanmış kanat, uzun boyun ve baş (uyurken yerde, uyanınca kalkık).
    function dragon(now, up, eyeOpen) {
      const u = H / 100, { x: px, h: ph } = G.pile, gy = groundY(), t = now / 1000;
      const breathe = Math.sin(t * 1.2) * 0.8;
      const RED = [hex('#e0503a'), hex('#b8382a'), hex('#8a2420'), hex('#5a1614')], BELLY = [hex('#f8d090'), hex('#e0a860')], WING = [hex('#8a2a3a'), hex('#6a1a2a')];
      const bx = px - Math.round(6 * u), by = gy - Math.round(ph * 0.75) - Math.round(4 * u), bw = Math.round(34 * u), bh = Math.round(17 * u + breathe);
      // kuyruk: yığının önünden kıvrılır
      for (let i = 0; i < 70; i++) {
        const f = i / 70, a = Math.PI * (0.1 + f * 1.1), rad = bw * (1.05 - f * 0.25);
        const x = Math.round(bx - Math.cos(a) * rad), y = Math.round(by + bh * 0.4 + Math.sin(a) * rad * 0.35), w = Math.round((1 - f) * 4 * u + 1);
        for (let j = -w; j <= w; j++) B.set(x, y + j, j < -w / 2 ? RED[0] : j > w / 2 ? RED[2] : RED[1]);
        if (i % 7 === 0 && f < 0.9) { B.set(x, y - w - 1, RED[3]); B.set(x, y - w - 2, RED[3]); }
      }
      // gövde (pullu)
      for (let y = -bh; y <= bh; y++) for (let x = -bw; x <= bw; x++) {
        const d = (x / bw) ** 2 + (y / bh) ** 2;
        if (d > 1) continue;
        let c = y > bh * 0.45 ? BELLY[(x >> 1) & 1] : d > 0.82 ? RED[3] : y < -bh * 0.4 ? RED[0] : RED[1];
        if (y <= bh * 0.45 && d <= 0.82 && ((x + (y >> 1) * 2) % 5 === 0) && (y & 1)) c = RED[2];
        B.set(bx + x, by + y, c);
      }
      // sırt dikenleri
      for (let x = -bw + 4; x < bw - 2; x += 5) { const y = by - Math.round(bh * Math.sqrt(Math.max(0, 1 - (x / bw) ** 2))); for (let j = 1; j <= 3; j++) B.set(bx + x + (j > 2 ? 1 : 0), y - j, RED[3]); }
      // katlanmış kanat
      const wx0 = bx - Math.round(bw * 0.3), wy0 = by - Math.round(bh * 0.7);
      for (let j = 0; j < Math.round(14 * u); j++) for (let i = 0; i < Math.round(26 * u) - j * 1.2; i++) {
        const x = wx0 + i + Math.round(j * 0.4), y = wy0 - j + Math.round(i * 0.25);
        B.set(x, y, i % 6 === 0 ? WING[1] : j === 0 ? RED[3] : WING[0]);
      }
      for (let j = 0; j < Math.round(16 * u); j++) B.set(wx0 + Math.round(j * 0.4), wy0 - j, RED[3]);
      // boyun ve baş: uyurken yığında sağa uzanır, uyanınca kalkar
      const lift = up * Math.round(16 * u);
      const nx0 = bx + Math.round(bw * 0.8), ny0 = by - Math.round(bh * 0.2);
      const hx = nx0 + Math.round(22 * u), hy = gy - Math.round(ph * 0.3) - lift;
      for (let i = 0; i <= 20; i++) {
        const f = i / 20, x = Math.round(nx0 + (hx - nx0) * f), y = Math.round(ny0 + (hy - ny0) * f - Math.sin(f * Math.PI) * 4 * u * (1 + up)), w = Math.round(4 * u - f * 1.5 * u);
        for (let j = -w; j <= w; j++) B.set(x, y + j, j > w / 3 ? BELLY[0] : j < -w / 2 ? RED[0] : RED[1]);
      }
      const head = ['....kk.......', '...kRRk......', '.kkRRRRkkk...', 'kRRRRRRRRRkk.', 'kRReRRRRRRRRk', 'kRRRRRRRRRRRn', '.kbbbbbbRRRk.', '..kkbbbbkkk..'];
      const hp = pal({ k: '#5a1614', R: '#c8402e', b: '#f0c080', n: '#3a0a0a', e: eyeOpen ? '#ffe040' : '#5a1614' });
      // ön ayak ve pençeler (yığının üstünde)
      const lx = bx + Math.round(bw * 0.55), ly = by + Math.round(bh * 0.55);
      for (let j = 0; j < Math.round(7 * u); j++) for (let i = 0; i < Math.round(5 * u); i++) B.set(lx + i + Math.round(j * 0.3), ly + j, i === 0 ? RED[3] : RED[1]);
      for (let c = 0; c < 3; c++) { const cx = lx + Math.round(u) + c * 2; B.set(cx, ly + Math.round(7 * u), hex('#e8e0c8')); B.set(cx + 1, ly + Math.round(7 * u) + 1, hex('#e8e0c8')); }
      // baş 2× büyütülmüş
      head.forEach((row, j) => [...row].forEach((ch, i) => { const c = hp[ch]; if (!c) return; for (let q = 0; q < 4; q++) B.set(hx - 6 + i * 2 + (q & 1), hy - 10 + j * 2 + (q >> 1), c); }));
      for (let j = 0; j < 7; j++) { B.set(hx - 1 - Math.round(j * 0.8), hy - 10 - j, hex('#e8e0c8')); B.set(hx + 4 - Math.round(j * 0.8), hy - 11 - j, hex('#d8d0b8')); }
      if (eyeOpen) { B.set(hx + 2, hy - 2, hex('#1a0a0a')); B.set(hx + 2, hy - 1, hex('#1a0a0a')); }
      for (let i = 0; i < 4; i++) B.set(hx + 6 + i * 3, hy + 4, WHITE); // dişler
      return { mx: hx + 20, my: hy + 2, asleep: !eyeOpen };
    }
    function thiefSpr(x, y, run, step, flip, sack) {
      const rows = run
        ? (step % 2 ? ['..hh..', '..sh..', '.cccc.', 'c.cc.c', '..pp..', '.p..p.', 'p....p'] : ['..hh..', '..sh..', '.cccc.', '.ccccc', '..pp..', '..pp..', '.p..p.'])
        : (step % 2 ? ['......', '..hh..', '..shc.', '.cccc.', '.cccc.', '.p.p..', 'p...p.'] : ['......', '..hh..', '..shc.', '.cccc.', '.cccc.', '..pp..', '.p..p.']);
      spr(B, rows, Math.round(x) - 3, Math.round(y) - rows.length, pal({ h: '#2a2a34', s: '#d8a078', c: '#3a3a52', p: '#22222c' }), flip);
      if (sack) spr(B, ['.y.', 'yyy', 'yyy'], Math.round(x) + (flip ? 2 : -5), Math.round(y) - 6, pal({ y: '#c8a050' }));
    }
    function draw(ctx) {
      const { now } = ctx;
      if (ctx.W !== W || ctx.H !== H || !B) { W = ctx.W; H = ctx.H; B = Buf(W, H); bgKey = ''; }
      const n = ctx.state?.focusTotal?.count ?? 0;
      const k = [W, H, Math.round(ctx.c * 4), ctx.kind, Math.floor(Math.sqrt(n))].join('|');
      if (k !== bgKey) { bgKey = k; sparkle = []; build(ctx, n); grade(bg, 0.25, 0); }
      const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0;
      last = now;
      if (banner) { banner.t += dt; if (banner.t > banner.life) banner = null; }
      const focusing = !!ctx.focusing;
      if (focusing && !lastFocus) say('NOBETTE');
      lastFocus = focusing;
      B.d.set(bg.d); B.m.set(bg.m);
      const u = H / 100, gy = groundY();
      if (ctx.night) moon(B, Math.round(W * 0.88), Math.round(H * 0.3), Math.round(2.5 * u), ctx.moon, ctx.sky[0]);
      // meşaleler
      for (const tc of torches) { if (tc.fx) paintFx(tc.fx, B, tc.x, tc.y + 8, 1, 3, now); pointLight(B, tc.x, tc.y, 40, hex('#ff9a40'), 0.8, 0.8); }
      // altın pırıltısı
      for (const [x, y] of sparkle) if (hash(x * 7 + y + Math.floor(now / 250)) < 0.08) { B.set(x, y, WHITE); B.blend(x + 1, y, WHITE, 0.5); B.blend(x - 1, y, WHITE, 0.5); B.blend(x, y - 1, WHITE, 0.5); B.blend(x, y + 1, WHITE, 0.5); }
      // hırsızlar
      if (!focusing && now > nextThief && thieves.length < 2 && !breath) { thieves.push({ x: W + 4, state: 'sneak', step: 0 }); nextThief = now + 8000 + R() * 12000; }
      const goal = G.pile.x + G.pile.w * 0.7;
      for (const th of thieves) {
        th.step += dt * (th.state === 'flee' ? 10 : 4);
        if (th.state === 'sneak') { th.x -= 9 * dt; if (th.x < goal) { th.state = 'grab'; th.t = 0; } if (wake <= 0 && th.x < goal + 40 && R() < 0.004) wake = 0.01; }
        else if (th.state === 'grab') { th.t += dt; if (th.t > 1.2) { th.state = 'away'; th.sack = true; stolen++; } }
        else if (th.state === 'away') th.x += 10 * dt;
        else th.x += 55 * dt;
        if (th.state === 'flee' && th.burn > 0) th.burn -= dt;
      }
      thieves = thieves.filter((t) => t.x < W + 10);
      // ejderha: uyanma, kükreme, ateş
      if (wake > 0) {
        wake += dt;
        if (wake > 0.8 && !roared) { roared = true; roar = 0.9; say('GRRR!', 1.0); }
        if (roar > 0) { roar -= dt; if (roar <= 0) { breath = fxOf('fireBreath', 1 + Math.floor(R() * 99)); breathT = 0; for (const t of thieves) { t.state = 'flee'; t.burn = 1.2; } } }
      }
      const up = focusing ? 0.6 : wake > 0 ? clamp(wake / 0.6) : 0;
      const head = dragon(now, up, focusing || wake > 0.2);
      if (breath) {
        breathT += dt;
        paintFx(breath, B, head.mx - 2, head.my, 1, 1, now);
        if (breathT > 1.7) { breath = null; wake = 0; roared = false; }
      }
      // horultu dumanı
      if (head.asleep && !breath) { const ph = (now / 1600) % 1; for (let i = 0; i < 3; i++) { const a = ph - i * 0.18; if (a > 0) B.blend(head.mx + a * 8, head.my - 3 - a * 10, hex('#b8b0b0'), 0.4 * (1 - a)); } }
      for (const th of thieves) {
        thiefSpr(th.x, gy, th.state === 'flee' || th.state === 'away', Math.floor(th.step), th.state === 'sneak' || th.state === 'grab' ? false : true, th.sack);
        if (th.burn > 0 && Math.floor(now / 80) % 2) { B.set(th.x, gy - 9, hex('#ffb040')); B.set(th.x + 1, gy - 10, hex('#fff0a0')); }
      }
      // ateş ışığı
      if (breath) pointLight(B, head.mx + 40, head.my, 70, hex('#ff8a3a'), 1, 0.8);
      // HUD
      coinIcon(B, HUD_X, 3); glyphs(B, String(n * 10 + 50), 'mini', HUD_X + 6, 3, [255, 214, 90], true);
      if (stolen) { const s = `-${stolen}`; glyphs(B, s, 'mini', W - 8 - widthOf(s, 'mini'), 3, [255, 120, 100], true); }
      hudClock(B, now, W);
      if (banner) { const w = widthOf(banner.text, 'big'); glyphs(B, banner.text, 'big', Math.round(W / 2 - w / 2), Math.round(H * 0.22), banner.t < 0.08 ? WHITE : gold, true); }
      return B;
    }
    function click() { if (!breath && wake <= 0) wake = 0.01; }
    return { draw, click, fps: 20, title: 'Ejderha yuvası: altın yığını odak turlarınla büyür, odaktayken ejderha nöbette · tıkla: ejderhayı uyandır' };
  }

  PS.register('zindan', zindan, { hd: true });
  PS.register('kale', kale, { hd: true });
  PS.register('ejderha', ejderha, { hd: true });
}
