// Klasör bulucu arayüzü: masaüstündeki "Klasör aç" kartı ve Ctrl+Alt+Boşluk penceresi aynı kodu kullanır.
// Yazdıkça ana süreçten eşleşen klasör ve dosyalar istenir; oklarla seçilir, Enter ya da tıklama açar
// (klasör Gezgin'de, dosya kendi programında). Shift+Enter ya da satırdaki 📁 düğmesi Gezgin'de yerini gösterir.
// Boş kutuda son açılanlar görünür. Sayfa yol görmez, yalnızca kimlik + ad + yer.
(() => {
  function mount(root, { limit = 5, onEsc, onOpened } = {}) {
    const input = root.querySelector('.fd-in');
    const list = root.querySelector('.fd-list');
    const msg = root.querySelector('.fd-msg');
    let items = [];
    let sel = 0;
    let seq = 0;
    let timer = null;
    let shownFor = null; // listedeki sonuçlar hangi yazıma ait

    const say = (text) => { msg.textContent = text; msg.hidden = !text; };

    function render() {
      list.replaceChildren(...items.map((it, i) => {
        const li = document.createElement('li');
        li.className = i === sel ? 'on' : '';
        const icon = document.createElement('i');
        icon.className = 'fd-ic';
        icon.textContent = it.kind === 'app' ? '🎮' : it.file ? '📄' : '📂';
        const text = document.createElement('div');
        const name = document.createElement('b');
        name.textContent = it.name;
        const where = document.createElement('span');
        where.textContent = it.where || '';
        text.append(name, where);
        li.append(icon, text);
        if (it.file) {
          const rev = document.createElement('button');
          rev.type = 'button';
          rev.className = 'fd-rev';
          rev.textContent = '📁';
          rev.title = 'Klasörde göster (Shift+Enter)';
          rev.setAttribute('aria-label', 'Klasörde göster');
          rev.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); open(i, true); });
          li.append(rev);
        }
        li.addEventListener('mousemove', () => { if (sel !== i) { sel = i; render(); } });
        li.addEventListener('mousedown', (e) => { e.preventDefault(); open(i); });
        return li;
      }));
      list.hidden = !items.length;
    }

    async function search() {
      const text = input.value;
      const mine = ++seq;
      const res = await window.masa.finderQuery(text);
      if (mine !== seq) return; // daha yeni bir yazım geldi
      items = (Array.isArray(res) ? res : []).slice(0, limit);
      shownFor = text;
      sel = 0;
      render();
      if (!text.trim()) say(items.length ? 'Son açılanlar' : '');
      else say(items.length ? '' : 'Bu adla bir klasör ya da dosya bulamadım.');
    }

    async function open(i, reveal = false) {
      const it = items[i];
      if (!it) return;
      const res = await window.masa.finderOpen(it.id, input.value, reveal);
      if (!res?.ok) { say(res?.error || 'Açılamadı.'); return; }
      reset();
      onOpened?.(it);
    }

    function reset() {
      input.value = '';
      items = [];
      shownFor = null;
      render();
      say('');
    }

    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 70); });
    input.addEventListener('focus', () => { if (!input.value) search(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); sel = (sel + 1) % items.length; render(); }
      else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; render(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(timer);
        // Hızlı yazıp Enter'a basınca liste eski yazıma ait olabilir: önce güncel sonuç alınır.
        const reveal = e.shiftKey;
        if (shownFor === input.value) open(sel, reveal); else search().then(() => open(0, reveal));
      }
      else if (e.key === 'Escape') { e.preventDefault(); reset(); onEsc?.(); }
    });

    return { focus: () => { input.focus(); input.select(); search(); }, reset };
  }

  window.Finder = { mount };
})();
