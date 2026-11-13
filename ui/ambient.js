// Ambiyans mikseri: yağmur, gök gürültüsü, şömine, rüzgâr, dalgalar, kuşlar, dere, kahverengi gürültü.
// Ses dosyası yok; hepsi Web Audio ile gürültüden ve osilatörden kodla üretilir. Ayar settings.ambient
// ({ on, master, duck, focus, mix: { ses: 0..100 } }); kartlar sayfası her durumda apply() çağırır.
// Çalmıyorken AudioContext askıya alınır (işlemci harcamaz). Müzik çalarken istenirse kısılır.
(() => {
  let ac = null, out = null, duck = null, timer = 0, sleepTimer = 0;
  const voices = new Map(); // ses → { gain, nodes, tick?, stop }
  const bufs = {};
  const rnd = (a, b) => a + Math.random() * (b - a);

  // 6 saniyelik döngü tamponları: beyaz, pembe, kahverengi gürültü.
  function noise(kind) {
    if (bufs[kind]) return bufs[kind];
    const n = ac.sampleRate * 6;
    const b = ac.createBuffer(2, n, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
        else {
          // Paul Kellet'in pembe gürültü süzgeci.
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
        }
      }
      // Döngü dikişi duyulmasın: baş ve son 50 ms'yi karıştır.
      const f = Math.floor(ac.sampleRate * 0.05);
      for (let i = 0; i < f; i++) { const t = i / f; d[i] = d[i] * t + d[n - f + i] * (1 - t); }
    }
    return (bufs[kind] = b);
  }
  function loop(kind, offset = Math.random() * 5) {
    const s = ac.createBufferSource();
    s.buffer = noise(kind);
    s.loop = true;
    s.start(ac.currentTime, offset);
    return s;
  }
  function biquad(type, freq, q = 0.7) {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }
  const gainOf = (v) => { const g = ac.createGain(); g.gain.value = v; return g; };
  const chain = (...nodes) => { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; };

  // Kısa bir gürültü patlaması (damla, çıtırtı): tampondan rastgele bir yer, hızlı sönüm.
  function burst(dest, when, { kind = 'white', dur = 0.02, peak = 0.5, type = 'bandpass', freq = 3000, q = 1, attack = 0.002 } = {}) {
    const s = ac.createBufferSource();
    s.buffer = noise(kind);
    const f = biquad(type, freq, q);
    const g = gainOf(0);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + attack + dur);
    chain(s, f, g, dest);
    s.start(when, Math.random() * 5);
    s.stop(when + attack + dur + 0.05);
  }

  // Her ses: sürekli katman + istenirse zamanlanan olaylar (tick: 100 ms'de bir, 0.4 sn ileriyi doldurur).
  const MAKERS = {
    gurultu(g) {
      const src = loop('brown');
      chain(src, biquad('lowpass', 700), gainOf(0.55), g);
      return { nodes: [src] };
    },
    yagmur(g) {
      const src = loop('pink');
      chain(src, biquad('highpass', 450), biquad('lowpass', 6500), gainOf(0.7), g);
      const drops = gainOf(0.35);
      drops.connect(g);
      let next = 0;
      return {
        nodes: [src],
        tick(t) {
          next = Math.max(next, t);
          while (next < t + 0.4) {
            burst(drops, next, { dur: rnd(0.008, 0.03), peak: rnd(0.05, 0.5), freq: rnd(1800, 6500), q: rnd(1, 4) });
            next += rnd(0.01, 0.07);
          }
        },
      };
    },
    gok(g) {
      // Arada bir uzaktan gürleme; sürekli katman yok.
      let next = 0;
      return {
        nodes: [],
        tick(t) {
          if (!next) next = t + rnd(3, 10);
          if (next > t + 0.4) return;
          const when = next, len = rnd(3, 7), near = Math.random() < 0.3;
          const s = ac.createBufferSource();
          s.buffer = noise('brown');
          const lp = biquad('lowpass', near ? 380 : 180);
          lp.frequency.setValueAtTime(near ? 900 : 260, when);
          lp.frequency.exponentialRampToValueAtTime(90, when + len);
          const env = gainOf(0);
          env.gain.setValueAtTime(0, when);
          env.gain.linearRampToValueAtTime(near ? 1.6 : 1, when + rnd(0.08, 0.6));
          for (let k = 1; k < 5; k++) env.gain.linearRampToValueAtTime(rnd(0.35, 1) * (1 - k / 6), when + (len * k) / 5);
          env.gain.linearRampToValueAtTime(0, when + len);
          chain(s, lp, env, g);
          s.start(when, Math.random() * 5);
          s.stop(when + len + 0.1);
          if (near) burst(g, when, { kind: 'white', dur: 0.35, peak: 0.35, type: 'highpass', freq: 1200, q: 0.5 });
          next = when + rnd(14, 40);
        },
      };
    },
    somine(g) {
      const roar = loop('brown');
      chain(roar, biquad('lowpass', 420), gainOf(0.5), g);
      const crack = gainOf(0.6);
      crack.connect(g);
      let next = 0;
      return {
        nodes: [roar],
        tick(t) {
          next = Math.max(next, t);
          while (next < t + 0.4) {
            const big = Math.random() < 0.08;
            burst(crack, next, { dur: big ? rnd(0.02, 0.06) : rnd(0.002, 0.012), peak: big ? rnd(0.5, 1) : rnd(0.08, 0.45), type: 'highpass', freq: big ? 900 : rnd(1500, 4000), q: 0.6, attack: 0.001 });
            // Çıtırtılar kümelenir: bazen art arda birkaç tane.
            next += Math.random() < 0.3 ? rnd(0.01, 0.04) : rnd(0.06, 0.4);
          }
        },
      };
    },
    ruzgar(g) {
      const src = loop('pink');
      const bp = biquad('bandpass', 500, 1.4);
      const amp = gainOf(0.6);
      chain(src, bp, biquad('lowpass', 2400), amp, gainOf(1.6), g);
      let next = 0;
      return {
        nodes: [src],
        tick(t) {
          if (next > t + 0.4) return;
          const when = Math.max(t, next), dur = rnd(1.8, 4.5);
          bp.frequency.setTargetAtTime(rnd(220, 1100), when, dur / 3);
          amp.gain.setTargetAtTime(rnd(0.15, 1), when, dur / 3);
          next = when + dur;
        },
      };
    },
    dalga(g) {
      const src = loop('brown');
      const src2 = loop('pink');
      const lp = biquad('lowpass', 500);
      const amp = gainOf(0.2);
      const mix = gainOf(1);
      chain(src, mix);
      chain(src2, gainOf(0.5), mix);
      chain(mix, lp, amp, gainOf(1.3), g);
      let next = 0;
      return {
        nodes: [src, src2],
        tick(t) {
          if (next > t + 0.4) return;
          const when = Math.max(t, next), rise = rnd(2, 3.2), fall = rnd(3.5, 5.5);
          amp.gain.cancelScheduledValues(when);
          amp.gain.setValueAtTime(amp.gain.value, when);
          amp.gain.linearRampToValueAtTime(rnd(0.75, 1.1), when + rise);
          amp.gain.linearRampToValueAtTime(rnd(0.12, 0.25), when + rise + fall);
          lp.frequency.cancelScheduledValues(when);
          lp.frequency.setValueAtTime(lp.frequency.value, when);
          lp.frequency.exponentialRampToValueAtTime(rnd(1800, 3200), when + rise);
          lp.frequency.exponentialRampToValueAtTime(380, when + rise + fall);
          next = when + rise + fall + rnd(0, 1.5);
        },
      };
    },
    kus(g) {
      // Ötüşler: hızlı frekans kaymalı kısa sinüs notaları; her kuşun kendi perdesi.
      const birds = Array.from({ length: 3 }, () => ({ base: rnd(2400, 4600), next: 0, pan: rnd(-0.8, 0.8) }));
      const dest = gainOf(0.22);
      dest.connect(g);
      return {
        nodes: [],
        tick(t) {
          for (const b of birds) {
            if (!b.next) b.next = t + rnd(0.5, 4);
            if (b.next > t + 0.4) continue;
            let when = b.next;
            const notes = Math.floor(rnd(2, 7)), shape = Math.random();
            const p = new StereoPannerNode(ac, { pan: b.pan });
            p.connect(dest);
            for (let i = 0; i < notes; i++) {
              const o = ac.createOscillator();
              const e = gainOf(0);
              const f0 = b.base * rnd(0.85, 1.2), len = rnd(0.05, 0.14);
              o.frequency.setValueAtTime(f0 * (shape < 0.5 ? 0.7 : 1.3), when);
              o.frequency.exponentialRampToValueAtTime(f0, when + len * 0.6);
              e.gain.setValueAtTime(0, when);
              e.gain.linearRampToValueAtTime(rnd(0.4, 1), when + 0.01);
              e.gain.exponentialRampToValueAtTime(0.0001, when + len);
              chain(o, e, p);
              o.start(when);
              o.stop(when + len + 0.02);
              when += len + rnd(0.02, 0.09);
            }
            b.next = when + rnd(1.2, 7);
          }
        },
      };
    },
    dere(g) {
      // Şırıltı: üç bant geçiren süzgeç hızla yer değiştirir.
      const src = loop('white');
      const bands = [biquad('bandpass', 900, 6), biquad('bandpass', 1700, 7), biquad('bandpass', 2800, 8)];
      const sum = gainOf(1.4);
      for (const b of bands) chain(src, b, sum);
      const bed = loop('pink');
      chain(bed, biquad('highpass', 600), gainOf(0.18), g);
      chain(sum, biquad('highpass', 400), g);
      let next = 0;
      return {
        nodes: [src, bed],
        tick(t) {
          next = Math.max(next, t);
          while (next < t + 0.4) {
            for (const [i, b] of bands.entries()) b.frequency.setTargetAtTime(rnd(600, 1400) * (1 + i * 0.8), next, 0.03);
            next += rnd(0.05, 0.14);
          }
        },
      };
    },
  };

  function ensure() {
    if (ac) return;
    ac = new AudioContext({ latencyHint: 'playback' });
    out = gainOf(0);
    duck = gainOf(1);
    chain(out, duck, ac.destination);
  }

  function tick() {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime;
    for (const v of voices.values()) {
      try { v.tick?.(t); } catch { /* zamanlama hatası tek sesi durdurmasın */ }
    }
  }

  function addVoice(id) {
    const g = gainOf(0);
    g.connect(out);
    const v = { gain: g, ...MAKERS[id](g) };
    voices.set(id, v);
    return v;
  }
  function dropVoice(id) {
    const v = voices.get(id);
    if (!v) return;
    voices.delete(id);
    const t = ac.currentTime;
    v.gain.gain.setTargetAtTime(0, t, 0.25);
    setTimeout(() => { for (const n of v.nodes) { try { n.stop(); } catch {} } v.gain.disconnect(); }, 1600);
  }

  let playing = false;
  // a: settings.ambient; ctx: { music: müzik çalıyor mu, focus: odak turu sürüyor mu }
  function apply(a, { music = false, focus = false } = {}) {
    const mix = a?.mix || {};
    const ids = Object.keys(MAKERS).filter((id) => mix[id] > 0);
    const want = !!a && ids.length > 0 && (a.on || (a.focus && focus));
    if (!want) {
      if (!playing) return;
      playing = false;
      out.gain.setTargetAtTime(0, ac.currentTime, 0.35);
      clearTimeout(sleepTimer);
      sleepTimer = setTimeout(() => {
        if (playing) return;
        for (const id of [...voices.keys()]) dropVoice(id);
        clearInterval(timer); timer = 0;
        ac.suspend();
      }, 2000);
      return;
    }
    ensure();
    clearTimeout(sleepTimer);
    if (ac.state !== 'running') ac.resume();
    if (!timer) timer = setInterval(tick, 100);
    playing = true;
    const t = ac.currentTime;
    for (const id of [...voices.keys()]) if (!ids.includes(id)) dropVoice(id);
    for (const id of ids) {
      const v = voices.get(id) || addVoice(id);
      // Kaydırıcı kulağa doğrusal gelsin: karesi.
      v.gain.gain.setTargetAtTime((mix[id] / 100) ** 2, t, 0.2);
    }
    out.gain.setTargetAtTime(((a.master ?? 70) / 100) ** 2 * 0.9, t, 0.3);
    duck.gain.setTargetAtTime(a.duck && music ? 0.28 : 1, t, music ? 0.6 : 1.2);
    tick();
  }

  window.MasaAmbient = { apply, playing: () => playing, sounds: Object.keys(MAKERS) };
})();
