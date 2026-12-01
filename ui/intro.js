// Açılış animasyonu (main/intro.js açar, ~2 sn sonra kapatır): logo ortada zıplayarak belirir, pixel kıvılcımlar saçılır,
// sonra küçülüp kavisle kart sütununun tepesine (tx, ty: pencereye göre) uçar. Zamanlama main/intro.js SEND_AT ile uyumlu.
(() => {
  const q = new URLSearchParams(location.search);
  const id = /^[a-z0-9]+$/.test(q.get('logo') || '') ? q.get('logo') : 'masa';
  const logo = document.getElementById('logo'), shadow = document.getElementById('shadow'), box = document.getElementById('intro');
  const cx = innerWidth / 2, cy = innerHeight / 2;
  const tx = (Number(q.get('tx')) || innerWidth - 200) - cx, ty = (Number(q.get('ty')) || 80) - cy;
  const COLORS = ['#fffaf0', '#c8b8ff', '#9ab0ff', '#ffd27a', '#8a7ac8'];
  function play() {
    // 0–520 ms: belirme (büyüyüp yerine oturur), 520–1050: zıplama, 1050–1600: sütuna uçuş.
    logo.animate([
      { transform: 'translate(0px, 0px) scale(0) rotate(-14deg)', opacity: 0 },
      { transform: 'translate(0px, 0px) scale(1.12) rotate(4deg)', opacity: 1, offset: 0.13 },
      { transform: 'translate(0px, 0px) scale(.96) rotate(-1deg)', opacity: 1, offset: 0.2 },
      { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1, offset: 0.26 },
      { transform: 'translate(0px, 6px) scale(1.06, .9) rotate(0deg)', opacity: 1, offset: 0.33 },
      { transform: 'translate(0px, -26px) scale(.96, 1.05) rotate(0deg)', opacity: 1, offset: 0.43 },
      { transform: 'translate(0px, 4px) scale(1.05, .93) rotate(0deg)', opacity: 1, offset: 0.52 },
      { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1, offset: 0.58, easing: 'cubic-bezier(.5,0,.7,.4)' },
      { transform: `translate(${tx * 0.35}px, ${ty * 0.35 - 60}px) scale(.62) rotate(10deg)`, opacity: 1, offset: 0.76, easing: 'cubic-bezier(.3,.4,.6,1)' },
      { transform: `translate(${tx}px, ${ty}px) scale(.14) rotate(18deg)`, opacity: 1, offset: 0.95 },
      { transform: `translate(${tx}px, ${ty}px) scale(.08) rotate(18deg)`, opacity: 0 },
    ], { duration: 1800, easing: 'ease-out', fill: 'forwards' });
    shadow.animate([
      { transform: 'scale(0)', opacity: 0 },
      { transform: 'scale(1)', opacity: 1, offset: 0.2 },
      { transform: 'scale(1.1)', opacity: 1, offset: 0.33 },
      { transform: 'scale(.6)', opacity: 0.5, offset: 0.43 },
      { transform: 'scale(1)', opacity: 1, offset: 0.52 },
      { transform: 'scale(.4)', opacity: 0, offset: 0.68 },
      { transform: 'scale(.4)', opacity: 0 },
    ], { duration: 1800, easing: 'ease-out', fill: 'forwards' });
    // Belirirken etrafa pixel kıvılcımlar.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.2, r = 120 + (i % 3) * 26, b = document.createElement('i');
      b.className = 'bit';
      b.style.background = COLORS[i % COLORS.length];
      box.append(b);
      b.animate([
        { transform: 'translate(0px, 0px) scale(.5)', opacity: 0 },
        { transform: `translate(${Math.cos(a) * r * 0.6}px, ${Math.sin(a) * r * 0.6}px) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) scale(.5)`, opacity: 0 },
      ], { duration: 620, delay: 120 + (i % 4) * 25, easing: 'steps(8, end)', fill: 'both' }).onfinish = () => b.remove();
    }
  }
  logo.addEventListener('load', play, { once: true });
  logo.addEventListener('error', () => { logo.src = 'img/logo/masa.png'; }, { once: true });
  logo.src = `img/logo/${id}.png`;
})();
