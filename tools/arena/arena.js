// Pixel kartın "Dövüş arenası" sahnesi: kervansaray avlusunda, kilim üstünde iki pixel dövüşçü kendi kendine dövüşür.
// Karakterler pixelfx'in iskelet karakteri (3B kemik → piksel, pixelfx/src/core/rig.js), her dövüşçü kendi kostümüyle
// boyanır: rig her pikselin hangi vücut parçası olduğunu söyler (kafa, yüz, gövde, kuşak, kol, bacak), ton aynen kalır.
// Hareketler pixelfx'in hazır hamleleri (hazırlanma → vuruş → vuruşta donma → toparlanma), vuruşlar efektleriyle birlikte.
// Dövüşçüler özgündür: hiçbir oyunun karakteri değildir. Saat HUD'un ortasında, gök gerçek saate ve havaya göre.
// Kaynak: tools/arena/arena.js → node tools/arena/build.mjs → ui/arena.js (tek dosya, klasik betik).
import { createAct, createFx, createFrame, clearFrame, composite, posed, READY, hex as phex, PAL, FONTS } from './pixelfx/src/core/index.js';
import { DUMMY_PAL } from './pixelfx/src/core/actor.js';
import './fxbridge.js';
import { PART } from './pixelfx/src/core/rig.js';
import * as uppercut from './pixelfx/src/fx/melee/uppercut.js';
import * as swordSlash from './pixelfx/src/fx/melee/sword-slash.js';
import * as doubleSlash from './pixelfx/src/fx/melee/double-slash.js';
import * as spinSlash from './pixelfx/src/fx/melee/spin-slash.js';
import * as thrust from './pixelfx/src/fx/melee/thrust.js';
import * as hammerSmash from './pixelfx/src/fx/melee/hammer-smash.js';
import * as spearSweep from './pixelfx/src/fx/melee/spear-sweep.js';
import * as daggerFlurry from './pixelfx/src/fx/melee/dagger-flurry.js';
import * as heavyCleave from './pixelfx/src/fx/melee/heavy-cleave.js';
import * as scytheReap from './pixelfx/src/fx/melee/scythe-reap.js';
import * as earthStomp from './pixelfx/src/fx/moves/earth-stomp.js';
import * as groundPound from './pixelfx/src/fx/moves/ground-pound.js';
import * as fireballThrow from './pixelfx/src/fx/moves/fireball-throw.js';
import * as iceLance from './pixelfx/src/fx/moves/ice-lance-throw.js';
import * as lightningCall from './pixelfx/src/fx/moves/lightning-call.js';
import * as meteorCall from './pixelfx/src/fx/moves/meteor-call.js';
import * as holySmite from './pixelfx/src/fx/moves/holy-smite.js';
import * as dashStrike from './pixelfx/src/fx/moves/dash-strike.js';
import * as parry from './pixelfx/src/fx/impacts/parry.js';
import * as hitSpark from './pixelfx/src/fx/impacts/hit-spark.js';

const PS = window.PixelScenes;
if (PS) {
  const { hex, mix, clamp, rng, hash, Buf, dgrad, grade, darkOf, warmOf } = PS.lib;
  const rgbOf = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
  const u32 = (c) => (255 << 24 | (c[2] & 255) << 16 | (c[1] & 255) << 8 | (c[0] & 255)) >>> 0;

  // ── Kostümler: her parça bir malzemeye, malzeme açıktan koyuya 4 ton.
  const P = PART;
  const SIDE = (n, f) => [P[n + 'N'], P[n + 'F'], f];
  const ZONES = (o) => {
    const m = new Array(32).fill('top');
    const put = (ids, mat) => { for (const id of [].concat(ids)) if (id) m[id] = mat; };
    put(P.head, o.head); put(P.face, o.face); put(P.neck, o.neck ?? o.face); put(P.chest, o.chest); put(P.waist, o.belt); put(P.pelvis, o.pants);
    for (const [a, b] of [SIDE('upper'), SIDE('elbow')]) put([a, b], o.upper);
    for (const [a, b] of [SIDE('fore')]) put([a, b], o.fore);
    for (const [a, b] of [SIDE('hand')]) put([a, b], o.hand ?? o.face);
    for (const [a, b] of [SIDE('thigh'), SIDE('knee')]) put([a, b], o.pants);
    for (const [a, b] of [SIDE('shin')]) put([a, b], o.shin ?? o.pants);
    for (const [a, b] of [SIDE('foot')]) put([a, b], o.feet);
    return m;
  };
  const ramp = (...h) => h.map(phex);
  const SKIN = ramp('#f2c39a', '#d99a72', '#b06f4e', '#7a4632');
  const TAN = ramp('#e0a878', '#bd8058', '#94593d', '#5e3424');
  const PALE = ramp('#f6dccb', '#dcb59f', '#ad8571', '#6e4f45');
  const FIGHTERS = [
    {
      id: 'alp', name: 'ALP', weapon: null, outline: '#140b10', emblem: '#ffd060', eye: '#1a0e12',
      mats: { skin: SKIN, hair: ramp('#4a3226', '#33221a', '#22160f', '#140c08'), gi: ramp('#e04848', '#b42a33', '#7e1c28', '#4c1020'), belt: ramp('#3a3440', '#26222c', '#18161e', '#0c0b10'), pants: ramp('#f2ece0', '#cfc6b6', '#a49a8a', '#6c655c'), wrap: ramp('#fffaf0', '#e6dccb', '#b9ad9a', '#7d7466') },
      zones: ZONES({ head: 'hair', face: 'skin', chest: 'gi', belt: 'belt', pants: 'pants', upper: 'skin', fore: 'wrap', hand: 'wrap', feet: 'skin' }),
      moves: [[uppercut, 3, 18], [earthStomp, 1, 20], [groundPound, 1, 20], [fireballThrow, 1, 16]], super: meteorCall, guard: READY,
    },
    {
      id: 'kuzgun', name: 'KUZGUN', weapon: 'sword', outline: '#0a0810', emblem: '#c03050', eye: '#ff4466', fxPalette: PAL.shadow,
      mats: { hood: ramp('#5a4a78', '#3e3058', '#2a2040', '#160f24'), mask: ramp('#d8d4e4', '#aaa4bc', '#78728e', '#4a4560'), armor: ramp('#4e4466', '#36304c', '#241f36', '#120f1e'), sash: ramp('#d0384c', '#a02238', '#6c1428', '#3a0a18'), cloth: ramp('#3c3448', '#2a2434', '#1c1824', '#100c16'), boots: ramp('#2e2a36', '#201d27', '#15131a', '#0a090e') },
      zones: ZONES({ head: 'hood', face: 'mask', neck: 'hood', chest: 'armor', belt: 'sash', pants: 'cloth', upper: 'armor', fore: 'cloth', hand: 'cloth', feet: 'boots' }),
      moves: [[swordSlash, 2, 14], [doubleSlash, 2, 16], [spinSlash, 2, 15], [thrust, 1, 15], [dashStrike, 1, 20]], super: lightningCall,
    },
    {
      id: 'kor', name: 'KOR', weapon: 'hammer', outline: '#140a06', emblem: '#ff9a3a', eye: '#1a0c06', fxPalette: PAL.fire,
      mats: { skin: TAN, beard: ramp('#8a3a1c', '#6a2a14', '#4a1c0e', '#2a1008'), apron: ramp('#a8714a', '#83532f', '#5e3a20', '#3a2214'), iron: ramp('#9aa0aa', '#6e747e', '#4a4e58', '#2a2c34'), pants: ramp('#5a4a3e', '#43372e', '#2e261f', '#1a1612'), boots: ramp('#3a2a20', '#2a1e16', '#1c140e', '#0e0a07') },
      zones: ZONES({ head: 'beard', face: 'skin', neck: 'skin', chest: 'apron', belt: 'iron', pants: 'pants', upper: 'skin', fore: 'skin', hand: 'iron', feet: 'boots' }),
      moves: [[hammerSmash, 3, 22], [fireballThrow, 1, 16], [groundPound, 1, 20]], super: meteorCall,
    },
    {
      id: 'ayaz', name: 'AYAZ', weapon: 'spear', outline: '#081018', emblem: '#9ae6ff', eye: '#0c1a2a', fxPalette: PAL.ice,
      mats: { skin: PALE, fur: ramp('#ffffff', '#dfe8f0', '#b2c0d0', '#7a889c'), tunic: ramp('#5ab0d8', '#3a86b4', '#265e88', '#173c5a'), belt: ramp('#c8a060', '#9a7640', '#6c5028', '#3e2c16'), pants: ramp('#8a96a8', '#66728a', '#48526a', '#2c3448') },
      zones: ZONES({ head: 'fur', face: 'skin', neck: 'fur', chest: 'tunic', belt: 'belt', pants: 'pants', upper: 'tunic', fore: 'fur', hand: 'skin', feet: 'fur' }),
      moves: [[spearSweep, 3, 17], [iceLance, 1, 17], [daggerFlurry, 0, 15]], super: holySmite,
    },
  ];
  // Boss: Claude Code'un 5 saatlik limiti %90'ı geçince sıradaki turda gelir; limit yenilenince gider.
  const BOSS = {
    id: 'kota', name: 'KOTA', boss: true, hp: 170, weapon: 'greatsword', outline: '#0c0406', emblem: '#ff3a2a', eye: '#ff3a2a', fxPalette: PAL.blood,
    mats: { helm: ramp('#5a2a2e', '#3e1a20', '#2a1014', '#16080a'), visor: ramp('#2a1416', '#1c0c0e', '#120708', '#080304'), plate: ramp('#7a3036', '#5a2026', '#3c1418', '#1e0a0c'), chain: ramp('#8a8e98', '#62666e', '#42454c', '#24262a'), dark: ramp('#3a2a2e', '#281c20', '#1a1214', '#0c0809') },
    zones: ZONES({ head: 'helm', face: 'visor', neck: 'chain', chest: 'plate', belt: 'chain', pants: 'dark', upper: 'plate', fore: 'chain', hand: 'dark', feet: 'dark' }),
    moves: [[heavyCleave, 3, 20], [scytheReap, 0, 18]], super: meteorCall,
  };
  FIGHTERS.push(BOSS);

  // Rig'in tonları: kabuk A..D, eklem E..G, dikiş J, mürekkep k, göğüs işareti m.
  const TONE = new Map();
  [['A', 0], ['B', 1], ['C', 2], ['D', 3]].forEach(([k, t]) => TONE.set(phex(DUMMY_PAL[k]) >>> 0, { t }));
  [['E', 1], ['F', 2], ['G', 3]].forEach(([k, t]) => TONE.set(phex(DUMMY_PAL[k]) >>> 0, { t }));
  TONE.set(phex(DUMMY_PAL.J) >>> 0, { seam: true });
  TONE.set(phex(DUMMY_PAL.k) >>> 0, { ink: true });
  TONE.set(phex(DUMMY_PAL.m) >>> 0, { mark: true });
  for (const f of FIGHTERS) {
    f.ink = phex(f.outline) >>> 0;
    f.mark = phex(f.emblem) >>> 0;
    f.eyeC = phex(f.eye) >>> 0;
    // Hamleler: [modül, ağırlık, hasar]. Silahlı dövüşçülerde duruş ilk silahlı hamlenin ilk pozu.
    f.list = f.moves.filter(([, w]) => w > 0).map(([mod, w, dmg]) => ({ mod, w, dmg, tx: mod.act?.target?.x ?? 60 }));
    if (!f.guard) f.guard = f.moves[0][0].act.poses[0][1];
  }
  const colorOf = (f, part, c) => {
    const k = TONE.get(c >>> 0);
    if (part === P.weapon || part === P.offWeapon || !k) return c;
    if (k.ink) return f.ink;
    if (k.mark) return f.mark;
    const mats = f.mats, r = mats[f.zones[part]] || mats[Object.keys(mats)[0]];
    return k.seam ? r[3] : r[k.t];
  };

  // ── Pozlar
  const HURT = { ...READY, lean: -6, crouch: 5, fx: -1, fy: -22, bx: 3, by: -27, ffx: 6, fbx: -9 };
  const BLOCK = { ...READY, crouch: 5, lean: -2, fx: 9, fy: -31, bx: 11, by: -27, ffx: 6, fbx: -8 };
  const KNEEL = { ...READY, crouch: 12, lean: 7, fx: 12, fy: -6, bx: 6, by: -10, ffx: 9, fbx: -8 };
  const DOWN = { ...READY, crouch: 15, lean: 12, fx: 15, fy: -1, bx: 10, by: -1, ffx: 10, fbx: -10, hy: 3 };
  const WIN = { ...READY, crouch: 1, lean: -1, fx: 3, fy: -43, bx: 9, by: -24, ffx: 4, fbx: -6, turn: 1 };
  const posTo = (a, b, u) => {
    const o = { ...b };
    for (const k of Object.keys(b)) if (typeof b[k] === 'number' && typeof a[k] === 'number') o[k] = a[k] + (b[k] - a[k]) * u;
    return o;
  };

  // Seviye: bütün odak turlarından. 0 → 1, 2 → 2, 8 → 3, 18 → 4, 32 → 5, 50 → 6 … en çok 9.
  const levelOf = (n) => Math.min(9, 1 + Math.floor(Math.sqrt(Math.max(0, n) / 2)));
  // Tek renkten açıktan koyuya 4 ton (takım rengi kostüm).
  const shades = (h) => { const c = rgbOf(phex(h)); return [mix(c, [255, 255, 255], 0.28), c, mix(c, [0, 0, 0], 0.3), mix(c, [0, 0, 0], 0.58)].map(u32); };
  const GOLD = ramp('#fff0a0', '#ffd050', '#c89020', '#7a5410');

  function arena(kit) {
    let W = 0, H = 0, B = null, bg = null, bgKey = '', F = null, U = null, last = 0, clock = 0;
    const R = rng(4242);
    let round = 0, phase = 'intro', phaseT = 0, banner = null, cur = null, lingering = [], sparks = [], cheer = 0, superNext = false, rest = 0.6;
    let L = null, Rf = null, env = null, youLvl = 1, seenLvl = 0, seenFocus = -1, focusWin = false;
    const youId = () => env?.state?.settings?.arenaFighter || 'alp';
    const bossWanted = () => (env?.state?.claude?.limits?.five_hour?.used_percentage ?? 0) >= 90;
    const floorY = () => H - 6;

    function fighter(def, side, lvl) {
      const max = def.hp ?? 100;
      const f = { def, side, lvl, max, x: 0, face: side ? -1 : 1, hp: max, shown: max, lag: max, wins: 0, mode: 'idle', t: 0, vx: 0, flash: 0, skin: null, skinT: 0, walked: 0, pose: def.guard, tx: 0 };
      dress(f);
      return f;
    }
    // Kostüm: senin dövüşçün maç gününde takım renklerini, 6. seviyeden sonra altın kuşak takar.
    function dress(f) {
      const mats = { ...f.def.mats };
      const zones = f.def.zones;
      let mark = f.def.mark;
      if (f.side === 0) {
        const cols = env?.matchDay?.colors;
        if (cols?.length) {
          mats[zones[P.chest]] = shades(cols[0]);
          mats[zones[P.waist]] = shades(cols[1] || cols[0]);
          mark = phex(cols[1] || '#ffffff') >>> 0;
        }
        if (f.lvl >= 6 && !cols?.length) { mats[zones[P.waist]] = GOLD; mark = GOLD[1]; }
      }
      f.look = { mats, zones, ink: f.def.ink, mark };
      f.dressed = env?.matchDay?.colors?.join() || '';
    }
    function newPair() {
      const you = FIGHTERS.find((d) => d.id === youId()) || FIGHTERS[0];
      const others = FIGHTERS.filter((d) => d !== you && !d.boss);
      const foe = bossWanted() ? BOSS : others[Math.floor(R() * others.length)];
      L = fighter(you, 0, youLvl);
      Rf = fighter(foe, 1, foe.boss ? youLvl + 2 : Math.max(1, youLvl + Math.floor(R() * 3) - 1));
    }
    function startRound() {
      // Yeni eşleşme: üç turda bir, dövüşçün değişince, boss gelince ya da gidince.
      const swap = !L || L.wins + Rf.wins >= 3 || L.def.id !== youId() || !!Rf.def.boss !== bossWanted();
      if (swap) { newPair(); round = 0; }
      round++;
      for (const f of [L, Rf]) Object.assign(f, { hp: f.max, shown: f.max, lag: f.max, mode: 'idle', vx: 0, flash: 0, skin: null, pose: f.def.guard });
      L.x = W * 0.3; Rf.x = W * 0.7; L.face = 1; Rf.face = -1;
      cur = null;
      phase = 'intro'; phaseT = 0;
      banner = Rf.def.boss && round === 1 ? { text: 'BOSS: KOTA', t: 0, life: 1.6, gold: false } : { text: `TUR ${round}`, t: 0, life: 1.3, gold: true };
      rest = 1.8;
    }
    const say = (text, life = 1.1, gold = true) => { banner = { text, t: 0, life, gold }; };

    // ── Sıradaki karşılaşma: kim, hangi hamle, nerede durulacak.
    function plan() {
      const att = focusWin ? L : R() < 0.5 ? L : Rf, def = att === L ? Rf : L;
      const room = W - 34;
      let pick;
      if (focusWin) {
        focusWin = false;
        const tx = L.def.super.act?.target?.x ?? 60;
        if (tx <= room) pick = { mod: L.def.super, dmg: def.hp + 5, tx, super: true, focus: true, raw: true };
        else {
          // Süper hamle sahneye sığmıyorsa sığan en ağır hamleyle bitirir.
          const m = L.def.list.filter((x) => x.tx <= room).sort((a, b) => b.dmg - a.dmg)[0];
          if (m) pick = { ...m, dmg: def.hp + 5, super: true, focus: true, raw: true };
        }
      }
      // 4. seviyeden sonra senin dövüşçün ara sıra kendiliğinden süper hamle yapar.
      if (!pick && att === L && L.lvl >= 4 && R() < 0.07) superNext = true;
      if (!pick && superNext) {
        const tx = att.def.super.act?.target?.x ?? 60;
        if (tx <= room) pick = { mod: att.def.super, dmg: 34, tx, super: true };
        superNext = false;
      }
      if (!pick) {
        // Senin dövüşçünde seviye hamle açar: 1. seviyede iki hamle, her seviyede bir fazla.
        const open = att === L ? att.def.list.slice(0, 1 + att.lvl) : att.def.list;
        const ok = open.filter((m) => m.tx <= room);
        if (!ok.length) return;
        let r = R() * ok.reduce((s, m) => s + m.w, 0);
        pick = ok.find((m) => (r -= m.w) < 0) || ok[0];
      }
      // İkisinin ortası korunur, hamlenin mesafesine açılır; sahneden taşarsa kaydırılır.
      const dir = att.x < def.x ? 1 : -1;
      let c = (att.x + def.x) / 2;
      c = clamp(c, 17 + pick.tx / 2, W - 17 - pick.tx / 2);
      att.tx = c - (dir * pick.tx) / 2;
      def.tx = c + (dir * pick.tx) / 2;
      att.face = dir; def.face = -dir;
      cur = { att, def, pick, act: null };
      phase = 'walk';
    }
    function begin() {
      const { att, pick } = cur;
      const o = { x: Math.round(att.x), y: floorY(), flip: att.face < 0, seed: 1 + Math.floor(R() * 999) };
      if (att.def.fxPalette && pick.mod.meta?.options?.palette && !pick.super && /melee/.test(pick.mod.meta.tags?.join(' ') || '')) o.palette = att.def.fxPalette;
      const act = createAct(pick.mod, o);
      const hits = (pick.mod.act?.hits || []).filter((h) => h.target !== false).length || 1;
      const lvlK = pick.raw ? 1 : 1 + (att.lvl - 1) * 0.06;
      act.onHit = (h) => hit(cur, h, (pick.dmg * lvlK) / hits);
      cur.act = act;
      cur.ox = att.x;
      cur.end = Math.max(...(pick.mod.act?.poses || [[0]]).map((p) => p[0]));
      att.mode = 'act';
      if (pick.focus) say('ODAK TAMAM!', 1.3);
      else if (pick.super) say(pick.mod === meteorCall ? 'METEOR!' : pick.mod === lightningCall ? 'YILDIRIM!' : 'NUR!', 1.2);
      phase = 'act';
    }
    function hit(c, h, dmg) {
      const def = c.def;
      if (def.hp <= 0) return;
      const blocked = !c.pick.super && def.mode !== 'hurt' && R() < (def.def.boss ? 0.3 : 0.22);
      const cx = def.x - def.face * 5, cy = floorY() + Math.round(h.y ?? -26);
      if (blocked) {
        def.mode = 'block'; def.t = 0;
        def.hp = Math.max(1, def.hp - dmg * 0.2);
        def.vx = -def.face * 22;
        sparks.push(createFx(parry, { x: Math.round(cx), y: cy, flip: def.face > 0, seed: 1 + Math.floor(R() * 99) }));
        return;
      }
      def.hp = Math.max(0, def.hp - dmg * (0.85 + R() * 0.3));
      def.mode = 'hurt'; def.t = 0;
      def.flash = h.flash ?? 0.07;
      if (h.skin) { def.skin = h.skin; def.skinT = 1.1; }
      def.vx = -def.face * (34 + Math.abs(h.push ?? 1.5) * 14);
      cheer = 0.7;
      if (!h.stop || h.stop < 0.08) sparks.push(createFx(hitSpark, { x: Math.round(cx), y: cy, flip: def.face > 0, seed: 1 + Math.floor(R() * 99) }));
      if (def.hp <= 0) {
        def.mode = 'ko'; def.t = 0;
        c.ko = true;
      }
    }

    // ── Güncelleme
    function update(dt) {
      clock += dt;
      if (banner) { banner.t += dt; if (banner.t > banner.life) banner = null; }
      if (cheer > 0) cheer -= dt;
      const frozen = cur?.act?.frozen;
      // Vuruşta her şey bir an durur (act kendi donmasını tutar).
      if (cur?.act) cur.act.update(dt);
      for (const a of lingering) a.update(dt);
      lingering = lingering.filter((a) => !a.done());
      for (const s of sparks) s.update(dt);
      sparks = sparks.filter((s) => !s.done());
      if (frozen) return;
      for (const f of [L, Rf]) {
        f.t += dt;
        if (f.flash > 0) f.flash -= dt;
        if (f.skinT > 0) { f.skinT -= dt; if (f.skinT <= 0) f.skin = null; }
        f.hp = Math.max(0, f.hp);
        f.shown += (f.hp - f.shown) * Math.min(1, dt * 14);
        if (f.lag > f.shown) f.lag = Math.max(f.shown, f.lag - dt * (f.lag - f.shown > 1 ? 30 : 60));
        if (f.vx) {
          f.x = clamp(f.x + f.vx * dt, 17, W - 17);
          f.vx *= Math.pow(0.0015, dt);
          if (Math.abs(f.vx) < 2) f.vx = 0;
        }
        if ((f.mode === 'hurt' && f.t > 0.38) || (f.mode === 'block' && f.t > 0.42) || (f.mode === 'win' && phase !== 'ko' && f.t > 1.4)) f.mode = 'idle';
      }
      phaseT += dt;
      if (phase === 'intro') {
        if (phaseT > 1.3 && banner?.text?.startsWith('TUR')) say('VUR!', 0.7);
        if (phaseT > 2.1) { phase = 'pause'; rest = 0.3; }
      } else if (phase === 'pause') {
        rest -= dt;
        if (rest <= 0) plan();
      } else if (phase === 'walk') {
        let done = true;
        for (const f of [cur.att, cur.def]) {
          if (f.mode === 'ko') continue;
          const d = f.tx - f.x;
          if (Math.abs(d) > 0.6) {
            done = false;
            const step = Math.sign(d) * Math.min(Math.abs(d), 30 * dt);
            f.x += step; f.walked += Math.abs(step);
            f.mode = 'walk';
          } else { f.x = f.tx; if (f.mode === 'walk') f.mode = 'idle'; }
        }
        if (done || phaseT > 4) { phaseT = 0; begin(); }
      } else if (phase === 'act') {
        const a = cur.act;
        if (a.t >= cur.end || a.done()) {
          // Hamle bitti: adımları gövdeye işlenir, efekt kalan ömrünü arkada tamamlar.
          const q = a.pose || {};
          cur.att.x = clamp(cur.ox + cur.att.face * (q.x ?? 0), 17, W - 17);
          cur.att.mode = 'idle';
          if (!a.done()) lingering.push(a);
          if (L.x > Rf.x !== (L.face < 0)) { L.face = L.x < Rf.x ? 1 : -1; Rf.face = -L.face; }
          if (cur.ko) {
            const win = cur.att;
            win.wins++;
            win.mode = 'win'; win.t = 0;
            say('K.O.', 1.4);
            phase = 'ko'; phaseT = 0;
          } else { phase = 'pause'; rest = 0.35 + R() * 0.8; }
          cur = phase === 'ko' ? cur : null;
        }
      } else if (phase === 'ko') {
        if (phaseT > 1.5 && banner?.text === 'K.O.') say(`${cur.att.def.name} KAZANDI`, 2.2, false);
        if (phaseT > 4.2) startRound();
      }
    }

    // ── Gövde: rig pozu, kostümle boyanır.
    function body(f, q, sx, sy) {
      const r = posed(q), flip = f.face < 0, def = f.def;
      const X = Math.round(f.x) + sx, Y = floorY() + Math.round(q.y ?? 0) + sy;
      const ox = Math.round(q.x ?? 0) * (flip ? -1 : 1);
      const flash = f.flash > 0, sk = f.skin && SKINS[f.skin];
      let ex = -99, ey = 99;
      for (let i = 0; i < r.n; i++) if (r.part[i] === P.face && !r.ink[i]) { if (r.ys[i] < ey || (r.ys[i] === ey && r.xs[i] > ex)) { ey = r.ys[i]; ex = r.xs[i]; } }
      for (let i = 0; i < r.n; i++) {
        const lx = r.xs[i], px = X + ox + (flip ? -lx - 1 : lx), py = Y + r.ys[i];
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        let c = colorOf(f.look, r.part[i], r.color[i]);
        if (flash && !r.ink[i]) c = 0xffffffff;
        else if (sk && !r.ink[i]) c = u32(mix(rgbOf(c), sk[0], sk[1] * clamp(f.skinT)));
        F.color[py * W + px] = c;
      }
      // Göz: yüzün en önündeki üst pikselin iki altı.
      if (ex > -99 && !flash) {
        const px = X + ox + (flip ? -(ex - 1) - 1 : ex - 1), py = Y + ey + 2;
        if (px >= 0 && py >= 0 && px < W && py < H) F.color[py * W + px] = def.eyeC;
      }
    }
    const SKINS = { char: [[26, 12, 14], 0.7], ice: [[168, 232, 255], 0.65], shadow: [[58, 26, 112], 0.5], holy: [[255, 244, 192], 0.5], red: [[255, 32, 64], 0.45], shock: [[143, 214, 255], 0.6], poison: [[88, 196, 58], 0.5] };

    function poseOf(f) {
      const g = f.def.weapon ? f.def.guard : READY;
      const breathe = (Math.floor(f.t * 2.4 + f.side) & 1);
      if (cur?.act && cur.att === f && f.mode === 'act') { const q = cur.act.pose || g; return f.def.weapon && !q.weapon ? { ...q, weapon: f.def.weapon, sa: q.sa ?? -1.2 } : q; }
      if (f.mode === 'walk') {
        const s = Math.floor(f.walked / 3) & 1 ? 1 : -1;
        return { ...g, ffx: (g.ffx ?? 7) + s * 3, fbx: (g.fbx ?? -7) - s * 3, crouch: (g.crouch ?? 3) + (s > 0 ? 1 : 0) };
      }
      if (f.mode === 'hurt') return { ...HURT, weapon: g.weapon, sa: g.sa };
      if (f.mode === 'block') return { ...BLOCK, weapon: g.weapon, sa: -1.2 };
      if (f.mode === 'ko') return f.t < 0.25 ? posTo(HURT, KNEEL, f.t / 0.25) : posTo(KNEEL, DOWN, clamp((f.t - 0.25) / 0.3));
      if (f.mode === 'win') return f.t < 0.3 ? posTo(g, WIN, f.t / 0.3) : { ...WIN, crouch: WIN.crouch + ((Math.floor(f.t * 3) & 1)), fy: WIN.fy + ((Math.floor(f.t * 3) & 1)) };
      return { ...g, crouch: (g.crouch ?? 3) + breathe, fy: (g.fy ?? -21) + breathe, by: (g.by ?? -21) + breathe };
    }

    // ── Arka plan: kervansaray avlusu (gök, kubbe ve minare, kemerli taş duvar, fenerler, taş zemin, kilim).
    const SAND = [hex('#d8b48a'), hex('#c29a70'), hex('#a27c58'), hex('#7a5a40'), hex('#54402e')];
    function arches() {
      const n = Math.max(3, Math.round(W / 30)), out = [];
      for (let i = 0; i < n; i++) out.push(Math.round(((i + 0.5) / n) * W));
      return out;
    }
    function buildBg(ctx) {
      bg = Buf(W, H);
      const top = Math.round(H * 0.24), hz = Math.round(H * 0.62), dark = darkOf(ctx.c), warm = warmOf(ctx.c);
      // Gök
      dgrad(bg, 0, W - 1, 0, top + 2, [ctx.sky[0], ctx.sky[1]], true);
      if (ctx.night && (ctx.kind === 'clear' || ctx.kind === 'part')) for (let i = 0; i < W / 3; i++) { const x = Math.floor(hash(i * 13) * W), y = Math.floor(hash(i * 7 + 3) * top); bg.sky(x, y, mix([255, 255, 255], ctx.sky[0], 0.2 + hash(i) * 0.5)); }
      // Uzakta kubbe ve minare (gökle karışan siluet)
      const sil = mix(ctx.sky[1], [40, 30, 44], 0.55), silHi = mix(sil, ctx.sky[1], 0.35);
      const dx = Math.round(W * 0.72), dr = Math.round(H * 0.13);
      for (let y = -dr; y <= 0; y++) for (let x = -dr; x <= dr; x++) if (x * x + y * y * 1.1 <= dr * dr) bg.set(dx + x, top + 1 + y, x < -dr * 0.4 ? silHi : sil);
      for (let y = top + 1 - dr - 3; y < top + 1 - dr; y++) bg.set(dx, y, sil);
      const mx = Math.round(W * 0.86);
      for (let y = 2; y <= top; y++) for (let x = -1; x <= 1; x++) bg.set(mx + x, y, x < 0 ? silHi : sil);
      for (let x = -2; x <= 2; x++) bg.set(mx + x, Math.round(top * 0.45), sil);
      bg.set(mx, 1, sil); bg.set(mx, 0, sil);
      // Taş duvar: sıralar, şaşırtmalı bloklar, üstte saçak.
      for (let y = top; y < hz; y++) for (let x = 0; x < W; x++) {
        const row = Math.floor((y - top) / 4), ry = (y - top) % 4, off = row % 2 ? 4 : 0, rx = (x + off) % 9;
        let c = SAND[1];
        if (ry === 3 || rx === 8) c = SAND[3];
        else if (ry === 0 || rx === 0) c = SAND[0];
        else if ((hash(x * 31 + y * 17) < 0.07)) c = SAND[2];
        bg.set(x, y, c);
      }
      for (let x = 0; x < W; x++) { bg.set(x, top - 1, SAND[0]); bg.set(x, top, SAND[0]); bg.set(x, top + 1, SAND[3]); if ((x >> 1) % 2 === 0) bg.set(x, top - 2, SAND[1]); }
      // Kemerler: sivri kemer, içi derin gölge; ortadaki büyük taç kapı (bezemeli çerçeve).
      const AW = 6, AH = hz - top - 5;
      for (const ax of arches()) {
        for (let y = 0; y < AH; y++) {
          const yy = hz - 1 - y, k = y / AH;
          const half = k < 0.55 ? AW : AW * Math.sqrt(Math.max(0, 1 - ((k - 0.55) / 0.45) ** 2)) * 0.9 + (1 - (k - 0.55) / 0.45) * 0.4;
          for (let x = -Math.round(half); x <= Math.round(half); x++) {
            const depth = clamp((Math.abs(x) / Math.max(1, half)) * 0.5 + (1 - k) * 0.2);
            bg.set(ax + x, yy, mix([22, 14, 22], [52, 34, 40], depth));
          }
          bg.set(ax - Math.round(half) - 1, yy, SAND[0]);
          bg.set(ax + Math.round(half) + 1, yy, SAND[3]);
        }
      }
      // Zemin: taş döşeme, ufka doğru sıkışan sıralar, ortadan açılan derzler.
      const vx = W / 2, fl = [hex('#b89676'), hex('#a5835f'), hex('#8c6c4c'), hex('#6e5238')];
      for (let y = hz; y < H; y++) {
        const v = (y - hz) / (H - hz), depth = Math.floor(Math.sqrt(v) * 7 + 0.0001), prev = Math.floor(Math.sqrt(Math.max(0, (y - 1 - hz) / (H - hz))) * 7);
        for (let x = 0; x < W; x++) {
          const spread = 0.35 + v * 1.3, u = (x - vx) / spread;
          let c = fl[depth % 2];
          if (y === hz) c = fl[3];
          else if (depth !== prev) c = fl[2];
          else if (Math.abs(((u / 10) % 1 + 1) % 1 - 0.5) > 0.47) c = fl[2];
          bg.set(x, y, mix(c, fl[3], (1 - v) * 0.35));
        }
      }
      // Kilim: ortada yamuk; kenar şeridi, kırmızı zemin, baklava motifleri.
      const ky0 = hz + 3, ky1 = H - 1;
      const KR = [hex('#b8323a'), hex('#8e2230'), hex('#e8d8b8'), hex('#26304a'), hex('#e0a040')];
      for (let y = ky0; y <= ky1; y++) {
        const v = (y - ky0) / (ky1 - ky0), half = W * (0.3 + v * 0.14);
        for (let x = Math.round(vx - half); x <= Math.round(vx + half); x++) {
          const u = (x - (vx - half)) / (2 * half);
          const edge = Math.min(u, 1 - u) * 2 * half, ev = Math.min(y - ky0, ky1 - y);
          let c = KR[0];
          if (edge < 1 || ev < 1) c = KR[3];
          else if (edge < 3 || ev < 2) c = (Math.floor(x / 2 + y) % 2) ? KR[2] : KR[3];
          else {
            const cx = ((u * 6) % 1) - 0.5, cy = (v * 2 % 1) - 0.5, d = Math.abs(cx) * 1.6 + Math.abs(cy);
            c = d < 0.18 ? KR[4] : d < 0.32 ? KR[2] : d < 0.42 ? KR[1] : KR[0];
          }
          bg.set(x, y, c);
        }
        // Püsküller
        if (y === ky0 || y === ky1) for (let x = Math.round(vx - half); x <= Math.round(vx + half); x += 2) bg.set(x, y + (y === ky0 ? -1 : 1), KR[2]);
      }
      // Gece ve akşam ışığı (gök hariç).
      grade(bg, dark * 0.85, warm);
      return { top, hz };
    }

    // Kemerlerdeki seyirciler ve fenerler: her karede.
    function life(ctx, G) {
      const dark = darkOf(ctx.c);
      const AW = 6;
      for (const [i, ax] of arches().entries()) {
        // seyirciler: iki üç baş, vuruşta zıplar
        for (let k = 0; k < 3; k++) {
          const hx = ax - 4 + k * 4 + (hash(i * 9 + k) < 0.5 ? 0 : 1), j = Math.floor(clock * 2 + i + k) & 1;
          const up = cheer > 0 && hash(i * 5 + k + Math.floor(clock * 8)) < 0.6 ? 2 : j;
          const by = G.hz - 2 - up, cloth = mix([[90, 40, 50], [40, 60, 90], [70, 70, 50]][(i + k) % 3], [10, 8, 14], 0.5 + dark * 0.3);
          for (let x = -1; x <= 1; x++) for (let y = 0; y < 3; y++) B.set(hx + x, by + y, cloth);
          const head = mix([120, 84, 64], [14, 10, 16], 0.45 + dark * 0.4);
          B.set(hx, by - 2, head); B.set(hx - 1, by - 1, head); B.set(hx, by - 1, head); B.set(hx + 1, by - 1, head);
          if (hash(i * 3 + k) < 0.3) B.set(hx, by - 3, mix([196, 40, 40], [20, 10, 14], dark * 0.4)); // fes
          // Maç günü: seyirciler takımının bayrağını sallar.
          const cols = env?.matchDay?.colors;
          if (cols?.length && k === 1) {
            const fc = cols.map((h) => rgbOf(phex(h))), wv = Math.floor(clock * 4 + i) & 1;
            for (let y = 1; y < 6; y++) B.set(hx + 2, by - y, [90, 70, 50]);
            for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) B.set(hx + 3 + x, by - 6 + y + (x > 1 ? wv : 0), y === 1 ? fc[1] || fc[0] : fc[0]);
          }
        }
        // fener: zincir, pirinç gövde, titreyen alev ve ışık halesi
        const lx = ax, ly = G.top + 6;
        for (let y = G.top + 2; y < ly; y++) B.set(lx, y, [60, 46, 40]);
        const fl = 0.75 + 0.25 * Math.sin(clock * 9 + i * 2) * Math.sin(clock * 5.3 + i);
        const glow = (0.25 + dark * 0.6) * fl;
        for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
          const d = Math.hypot(x, y * 1.15) / 7;
          if (d < 1) B.blend(lx + x, ly + 2 + y, [255, 190, 110], glow * (1 - d) * (1 - d) * 0.9);
        }
        B.set(lx - 1, ly, [150, 110, 50]); B.set(lx + 1, ly, [150, 110, 50]); B.set(lx, ly, [196, 150, 70]);
        B.set(lx - 1, ly + 1, [255, 200, 110]); B.set(lx, ly + 1, [255, 240, 190]); B.set(lx + 1, ly + 1, [255, 170, 80]);
        B.set(lx - 1, ly + 2, [255, 170, 80]); B.set(lx, ly + 2, fl > 0.85 ? [255, 255, 230] : [255, 220, 150]); B.set(lx + 1, ly + 2, [230, 140, 60]);
        B.set(lx - 1, ly + 3, [120, 86, 40]); B.set(lx, ly + 3, [150, 110, 50]); B.set(lx + 1, ly + 3, [120, 86, 40]);
        void AW;
      }
      // Hava
      if (ctx.kind === 'rain' || ctx.kind === 'storm') {
        for (let i = 0; i < W / 3; i++) {
          const x = (hash(i * 7) * W + clock * 18) % W, y = (hash(i * 3) * H + clock * 140 * (0.7 + hash(i * 11) * 0.5)) % H;
          B.blend(x, y, [200, 214, 255], 0.45); B.blend(x - 0.5, y - 1, [200, 214, 255], 0.3);
        }
      } else if (ctx.kind === 'snow') {
        for (let i = 0; i < W / 4; i++) B.set((hash(i) * W + Math.sin(clock + i) * 2) % W, (hash(i * 5) * H + clock * 8 * (0.5 + hash(i * 9))) % H, [244, 246, 255]);
      }
    }

    // ── HUD: can çubukları, adlar, ortada gerçek saat, kazanılan turlar; ortada büyük yazılar.
    function glyphs(str, font, x, y, c, shadow) {
      const Fn = FONTS[font];
      let cx = x;
      for (const ch of String(str)) {
        const g = Fn.glyphs[ch] ?? Fn.glyphs[ch.toUpperCase()];
        if (!g) { cx += Fn.space + Fn.gap; continue; }
        for (let r = 0; r < Fn.h; r++) for (let k = 0; k < g.w; k++) if (g.rows[r][k]) {
          if (shadow) for (const [ddx, ddy] of shadow === 'out' ? [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]] : [[1, 1]]) B.set(cx + k + ddx, y + r + ddy, [16, 10, 18]);
        }
        cx += g.w + Fn.gap;
      }
      cx = x;
      for (const ch of String(str)) {
        const g = Fn.glyphs[ch] ?? Fn.glyphs[ch.toUpperCase()];
        if (!g) { cx += Fn.space + Fn.gap; continue; }
        for (let r = 0; r < Fn.h; r++) for (let k = 0; k < g.w; k++) if (g.rows[r][k]) B.set(cx + k, y + r, typeof c === 'function' ? c(r, Fn.h) : c);
        cx += g.w + Fn.gap;
      }
      return cx - x - Fn.gap;
    }
    const widthOf = (str, font) => { const Fn = FONTS[font]; let w = 0; for (const ch of String(str)) { const g = Fn.glyphs[ch] ?? Fn.glyphs[ch.toUpperCase()]; w += (g ? g.w : Fn.space) + Fn.gap; } return w - Fn.gap; };
    function hud(now) {
      const d = new Date(now), hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
      const t = `${hh}:${mm}`, tw = widthOf(t, 'mini'), cx = Math.round(W / 2);
      // Sol üstte kartın ayar düğmesi var: çubuklar iki yandan da içeriden başlar.
      const IN = 13, bw = Math.max(16, Math.round(W / 2 - tw / 2 - 6 - IN));
      for (const f of [L, Rf]) {
        const left = f.side === 0, x0 = left ? IN : W - IN - bw, y0 = 8;
        for (let x = -1; x <= bw; x++) { B.set(x0 + x, y0 - 1, [16, 10, 18]); B.set(x0 + x, y0 + 3, [16, 10, 18]); }
        for (let y = -1; y <= 3; y++) { B.set(x0 - 1, y0 + y, [16, 10, 18]); B.set(x0 + bw, y0 + y, [16, 10, 18]); }
        const fill = Math.round((f.shown / f.max) * bw), lag = Math.round((f.lag / f.max) * bw);
        const low = f.shown < f.max * 0.25 && Math.floor(clock * 4) & 1;
        for (let x = 0; x < bw; x++) {
          const k = left ? bw - 1 - x : x; // dolgu ortadan dışarı doğru azalır
          for (let y = 0; y < 3; y++) {
            let c = [60, 30, 40];
            if (k < fill) c = y === 0 ? [255, 246, 170] : low ? [255, 90, 70] : y === 2 ? [230, 160, 30] : [255, 214, 60];
            else if (k < lag) c = [226, 52, 42];
            B.set(x0 + (left ? bw - 1 - k : k), y0 + y, c);
          }
        }
        // ad ve kazanılan turlar
        // Ad ve seviye (SV3); boss kırmızı.
        const nw = widthOf(f.def.name, 'mini'), lv = `SV${f.lvl}`, lw = widthOf(lv, 'mini');
        const nx = left ? x0 : x0 + bw - nw - lw - 3;
        glyphs(f.def.name, 'mini', nx, 1, f.def.boss ? [255, 110, 90] : [244, 240, 255], true);
        glyphs(lv, 'mini', nx + nw + 3, 1, f.side === 0 ? [255, 214, 90] : [170, 176, 200], true);
        for (let i = 0; i < f.wins; i++) { const wx = left ? x0 + bw - 3 - i * 4 : x0 + 1 + i * 4; B.set(wx, y0 + 5, [255, 210, 80]); B.set(wx + 1, y0 + 5, [255, 210, 80]); B.set(wx, y0 + 6, [200, 140, 40]); B.set(wx + 1, y0 + 6, [200, 140, 40]); }
      }
      // saat
      for (let y = 0; y < 9; y++) for (let x = -2; x < tw + 2; x++) B.set(cx - Math.round(tw / 2) + x, y + 1, y === 0 || y === 8 ? [60, 46, 70] : [20, 14, 26]);
      glyphs(t, 'mini', cx - Math.round(tw / 2), 3, [255, 214, 120]);
      // büyük yazı
      if (banner) {
        const font = widthOf(banner.text, 'big') < W - 8 ? 'big' : 'mini';
        const w = widthOf(banner.text, font), y = Math.round(H * 0.32);
        const pop = banner.t < 0.08;
        glyphs(banner.text, font, Math.round(W / 2 - w / 2), y, pop ? [255, 255, 255] : banner.gold ? (r, h) => (r < h / 2 ? [255, 236, 140] : [255, 150, 40]) : (r, h) => (r < h / 2 ? [240, 244, 255] : [170, 190, 255]), 'out');
      }
    }

    let bgGeo = null;
    function render(ctx) {
      if (!bg) { const g = buildBg(ctx); bgGeo = g; }
      const G = bgGeo;
      B.d.set(bg.d);
      life(ctx, G);
      clearFrame(F);
      const shake = cur?.act ? cur.act.shake : [0, 0];
      F.ox = -shake[0]; F.oy = -shake[1];
      const act = cur?.act, live = act && act.t >= 0;
      for (const a of lingering) a.fx.draw(F, 'back');
      if (live) act.fx.draw(F, 'back');
      // gölgeler
      for (const f of [L, Rf]) {
        const y = floorY() + 1, w = f.mode === 'ko' && f.t > 0.4 ? 13 : 8;
        for (let x = -w; x <= w; x++) { const px = Math.round(f.x) + x + shake[0]; if (px >= 0 && px < W && y < H) { const i = y * W + px; F.color[i] = (F.color[i] & 0xffffff) | (Math.max(F.color[i] >>> 24, 100) << 24); } }
      }
      // arkadaki önce: yere düşen ya da saldırmayan
      const order = [L, Rf].sort((a, b) => (a === cur?.att ? 1 : 0) - (b === cur?.att ? 1 : 0));
      for (const f of order) body(f, poseOf(f), shake[0], shake[1]);
      if (live) act.fx.draw(F, 'front');
      for (const a of lingering) a.fx.draw(F, 'front');
      for (const s of sparks) s.draw(F, 'front');
      composite(F, B.d, U, 0.9);
      hud(ctx.now);
      return B;
    }
    // Arka plan saatte dört kez, hava ya da boyut değişince yeniden çizilir.
    function drawWrap(ctx) {
      if (ctx.W !== W || ctx.H !== H) bg = null;
      const key = [ctx.W, ctx.H, Math.round(ctx.c * 4), ctx.kind, ctx.night].join('|');
      if (key !== bgKey) { bgKey = key; bg = null; }
      if (ctx.W !== W || ctx.H !== H) {
        W = ctx.W; H = ctx.H;
        B = Buf(W, H); F = createFrame(W, H); U = new Uint32Array(B.d.buffer);
        if (L) { L.x = clamp(L.x, 17, W - 17); Rf.x = clamp(Rf.x, 17, W - 17); }
      }
      env = ctx;
      const st = ctx.state;
      youLvl = levelOf(st?.focusTotal?.count ?? 0);
      if (!L) startRound();
      if (L.def.id !== youId() && phase !== 'act') startRound();
      if (seenLvl && youLvl > seenLvl) { L.lvl = youLvl; dress(L); say(`SEVIYE ${youLvl}!`, 1.6); L.mode = L.mode === 'idle' ? 'win' : L.mode; L.t = 0; }
      seenLvl = youLvl;
      L.lvl = youLvl;
      const done = st?.focus?.today?.count ?? -1;
      if (seenFocus >= 0 && done > seenFocus && Rf.hp > 0) focusWin = true;
      seenFocus = done;
      if ((ctx.matchDay?.colors?.join() || '') !== L.dressed) dress(L);
      const dt = last ? clamp((ctx.now - last) / 1000, 0, 0.1) : 0;
      last = ctx.now;
      update(dt);
      return render(ctx);
    }

    // Tıklayınca: sıradaki hamle süper hamle olur.
    function click() {
      superNext = true;
      if (phase === 'pause') rest = Math.min(rest, 0.15);
    }
    return { draw: drawWrap, click, fps: 24, title: 'Dövüş arenası: tıkla, sıradaki hamle süper olsun' };
  }

  PS.register('dovus', arena);
}
