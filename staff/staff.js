(() => {
  const API = 'https://lucky-find-api.rifflandgame.workers.dev';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (n == null ? '—' : '$' + Math.round(n).toLocaleString());
  let token = localStorage.getItem('lf-token') || '';

  const SITE_NAMES = { poshmark: 'Poshmark', vinted: 'Vinted', offerup: 'OfferUp', shopgoodwill: 'ShopGoodwill', amazon: 'Amazon', walmart: 'Walmart', reverb: 'Reverb', pricecharting: 'PriceCharting' };
  const DEFAULT_SITES = ['poshmark', 'vinted', 'offerup', 'shopgoodwill', 'amazon', 'walmart'];

  const OFFLINE = 'No connection. Check your Wi-Fi or signal and try again.';
  async function net(url, opts) {
    try { return await fetch(url, opts); } catch { throw new Error(navigator.onLine === false ? OFFLINE : 'Could not reach the pricing server. Try again in a moment.'); }
  }
  async function api(path, body, method) {
    const r = await net(API + path, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await r.json().catch(() => ({ error: 'Something went wrong. Try again.' }));
    if (r.status === 401 && path !== '/api/login') { signOut(); throw new Error(data.error || 'Please sign in again.'); }
    if (!r.ok) throw new Error(data.error || 'Something went wrong. Try again.');
    return data;
  }

  /* ---------- sign in ---------- */
  function showApp() { $('signin').hidden = true; $('app').hidden = false; maybeA2HS(); }
  function signOut() { token = ''; localStorage.removeItem('lf-token'); $('app').hidden = true; $('signin').hidden = false; }
  $('signinForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('signinErr').textContent = '';
    const btn = $('signinBtn'); btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      const r = await net(API + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('pw').value }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'That password is not right.');
      token = d.token; localStorage.setItem('lf-token', token); $('pw').value = ''; showApp();
    } catch (err) { $('signinErr').textContent = err.message; }
    finally { btn.disabled = false; btn.textContent = 'Sign in'; }
  });
  $('signOut').addEventListener('click', signOut);
  if (token) showApp(); else $('signin').hidden = false;

  /* ---------- tabs ---------- */
  const screens = ['capture', 'working', 'result', 'history'];
  function show(id) {
    screens.forEach((s) => ($(s).hidden = s !== id));
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-on', t.dataset.tab === (id === 'history' ? 'history' : 'capture')));
    scrollTo(0, 0);
  }
  let lastPriceScreen = 'capture';
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
    if (t.dataset.tab === 'history') { show('history'); loadHistory(); }
    else if (lastPriceScreen === 'working') show('working');
    else if (!$('capture').hidden) return;
    else if (!$('history').hidden && lastPriceScreen === 'result') show('result');
    else { newItem(); }
  }));

  /* ---------- photos ---------- */
  const shots = []; // { canvas, url }
  const FIRST_ADD_HTML = $('addFirst').innerHTML.replace(' id="camFirst"', '');
  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => res({ img, url }); img.onerror = () => rej(new Error('Could not open that photo.')); img.src = url;
    });
  }
  function toCanvas(img, max) {
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
  }
  async function addPhoto(file) {
    if (!file) return;
    const { img, url } = await loadImage(file);
    shots.push({ canvas: toCanvas(img, 1100), url });
    renderShots();
  }
  function renderShots() {
    const box = $('shots');
    box.innerHTML = '';
    shots.forEach((s, i) => {
      const d = document.createElement('div'); d.className = 'shot';
      d.innerHTML = `<img src="${s.url}" alt=""><button class="shot__x" type="button" aria-label="Remove photo">×</button>`;
      d.querySelector('button').onclick = () => { shots.splice(i, 1); renderShots(); };
      box.appendChild(d);
    });
    if (shots.length < 3) {
      const add = document.createElement('label');
      add.className = 'shot shot--add' + (shots.length ? '' : ' shot--big');
      add.innerHTML = shots.length
        ? `<input type="file" accept="image/*" capture="environment" hidden><svg viewBox="0 0 48 48"><path d="M24 12v24M12 24h24" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><span>Add tag or label</span>`
        : FIRST_ADD_HTML;
      add.querySelector('input').addEventListener('change', (e) => addPhoto(e.target.files[0]).catch((err) => alert(err.message)));
      box.appendChild(add);
    }
    $('extra').hidden = shots.length === 0;
    $('pickWrap').hidden = shots.length > 0;
    $('typeit').hidden = shots.length > 0;
  }
  $('pickFirst').addEventListener('change', (e) => { addPhoto(e.target.files[0]).catch((err) => alert(err.message)); e.target.value = ''; });
  $('camFirst').addEventListener('change', (e) => addPhoto(e.target.files[0]).catch((err) => alert(err.message)));
  $('clearShots').addEventListener('click', () => { shots.length = 0; $('note').value = ''; renderShots(); });

  // Several photos are sent as one picture side by side, so the AI sees the item and its tag together.
  function combined() {
    const h = 760;
    const parts = shots.map((s) => ({ c: s.canvas, w: Math.round(s.canvas.width * (h / s.canvas.height)) }));
    let total = parts.reduce((a, p) => a + p.w, 0) + (parts.length - 1) * 12;
    const scale = Math.min(1, 1700 / total);
    const c = document.createElement('canvas'); c.width = Math.round(total * scale); c.height = Math.round(h * scale);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    let x = 0; for (const p of parts) { g.drawImage(p.c, x, 0, p.w * scale, h * scale); x += (p.w + 12) * scale; }
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  }
  function thumb() {
    if (!shots.length) return null;
    const src = shots[0].canvas, s = 240 / Math.max(src.width, src.height);
    const c = document.createElement('canvas'); c.width = Math.round(src.width * s); c.height = Math.round(src.height * s);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72).split(',')[1];
  }

  /* ---------- price it ---------- */
  function step(n, state) { const el = $('s' + n); el.classList.remove('on', 'done'); if (state) el.classList.add(state); }
  function chipsFor(sites) { $('chips').innerHTML = sites.map((s) => `<span class="chip" data-s="${s}">${SITE_NAMES[s] || s}</span>`).join(''); }

  async function run({ typed, requery, info: knownInfo, thumbB64, photoUrl }) {
    lastPriceScreen = 'working';
    show('working');
    $('workErr').textContent = ''; $('workBack').hidden = true;
    const wp = $('workPhoto');
    if (photoUrl) { wp.className = 'work__photo'; wp.innerHTML = `<img src="${photoUrl}" alt="">`; }
    else { wp.className = 'work__photo typed'; wp.textContent = '?'; }
    step(1, 'on'); step(2); step(3); $('s1Text').textContent = typed ? `“${typed}”` : 'Reading the photo…';
    chipsFor(DEFAULT_SITES);
    try {
      let info = knownInfo;
      if (!info) {
        info = typed ? await api('/api/identify', { query: typed }) : await api('/api/identify', { image: combined(), note: $('note').value.trim() });
      }
      $('s1Text').textContent = cap((info.brand && !String(info.item).toLowerCase().includes(String(info.brand).toLowerCase()) ? info.brand + ' ' : '') + info.item);
      step(1, 'done'); step(2, 'on');
      const t3 = setTimeout(() => { step(2, 'done'); step(3, 'on'); }, 6500);
      const res = await api('/api/price', { info, query: requery || typed || undefined, thumb: thumbB64 || null });
      clearTimeout(t3);
      res.checked.forEach((c) => {
        let el = $('chips').querySelector(`[data-s="${c.source}"]`);
        if (!el) { $('chips').insertAdjacentHTML('beforeend', `<span class="chip" data-s="${c.source}">${SITE_NAMES[c.source] || c.source}</span>`); el = $('chips').querySelector(`[data-s="${c.source}"]`); }
        el.classList.add(typeof c.found === 'number' && c.found > 0 ? 'hit' : 'miss');
      });
      step(2, 'done'); step(3, 'done');
      await new Promise((r) => setTimeout(r, 450));
      showResult(res, photoUrl || (thumbB64 ? 'data:image/jpeg;base64,' + thumbB64 : null), thumbB64);
    } catch (err) {
      ['1', '2', '3'].forEach((n) => { if ($('s' + n).classList.contains('on')) step(n); });
      $('workErr').textContent = err.message || 'Something went wrong.'; $('workBack').hidden = false;
    }
  }
  $('workBack').addEventListener('click', () => { lastPriceScreen = 'capture'; show('capture'); });

  $('go').addEventListener('click', () => {
    if (!shots.length) return;
    run({ thumbB64: thumb(), photoUrl: shots[0].url });
  });
  $('typeForm').addEventListener('submit', (e) => {
    e.preventDefault(); const q = $('typed').value.trim(); if (!q) return;
    $('typed').blur(); run({ typed: q });
  });

  /* ---------- result ---------- */
  const TAG = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 16, 18, 20, 22, 24, 25, 28, 30, 32, 35, 38, 40, 45, 48, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 110, 120, 125, 135, 150, 165, 175, 185, 200, 225, 250, 275, 300, 350, 400, 450, 500];
  const tagRound = (x) => (!x || x < 1 ? 1 : x > 500 ? Math.round(x / 50) * 50 : TAG.reduce((b, s) => (Math.abs(s - x) < Math.abs(b - x) ? s : b), 1));
  let current = null;
  const cap = (t) => String(t || '').replace(/^\s*\S/, (c) => c.toUpperCase());
  const savedPct = +localStorage.getItem('lf-pct') || 35;
  $('pct').value = savedPct;

  function setPrices() {
    const pct = +$('pct').value; $('pctText').textContent = pct;
    const typ = current?.prices?.online?.typical;
    if (!typ) { $('storePrice').textContent = '$—'; $('quickPrice').textContent = '—'; $('topPrice').textContent = '—'; return; }
    $('storePrice').textContent = money(tagRound(typ * pct / 100));
    $('quickPrice').textContent = money(tagRound(typ * Math.max(0.12, pct / 100 - 0.1)));
    $('topPrice').textContent = money(tagRound(typ * Math.min(0.8, pct / 100 + 0.15)));
  }
  $('pct').addEventListener('input', () => {
    setPrices(); localStorage.setItem('lf-pct', $('pct').value);
    const p = $('storePrice'); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); setTimeout(() => p.classList.remove('bump'), 250);
  });

  let currentThumb = null;
  function showResult(res, img, thumbB64) {
    current = res; currentThumb = thumbB64 || (img && img.startsWith('data:image/jpeg;base64,') ? img.split(',')[1] : null);
    lastPriceScreen = 'result';
    show('result');
    const i = res.info || {};
    $('resThumb').innerHTML = img ? `<img src="${img}" alt="">` : '';
    $('resThumb').hidden = !img;
    $('resBrand').textContent = i.brand || '';
    $('resName').textContent = cap(i.item || res.query);
    $('resMeta').textContent = cap([i.era && i.era !== 'modern' ? i.era : '', i.category].filter(Boolean).join(' · '));
    setPrices();
    const p = res.prices || {};
    $('retail').textContent = money(p.retail);
    $('retailFrom').textContent = p.retail_from ? `from ${p.retail_from}` : 'no new listings found';
    $('online').textContent = money(p.online?.typical);
    $('onlineRange').textContent = p.online ? `usually ${money(p.online.low)}–${money(p.online.high)}` : 'not enough sales found';
    const n = p.counts || { sold: 0, listed: 0 };
    const conf = $('conf');
    if (p.basis === 'estimate') { conf.textContent = 'Few matches found, so this is a rough estimate. Double-check below.'; conf.style.setProperty('--c', '#a8502a'); }
    else if (p.confidence === 'high' && !(p.online && p.online.low > 0 && p.online.high / p.online.low > 3)) { conf.textContent = `Solid: based on ${n.sold} sold and ${n.listed} listed matches.`; conf.style.setProperty('--c', '#2f5d3a'); }
    else if (p.confidence === 'high' || p.confidence === 'medium') { conf.textContent = `Decent: based on ${n.sold} sold and ${n.listed} listed matches.`; conf.style.setProperty('--c', '#c39a45'); }
    else { conf.textContent = `Only ${n.sold + n.listed} matches. Worth a quick double-check below.`; conf.style.setProperty('--c', '#a8502a'); }
    $('tip').textContent = i.check ? 'Before pricing: ' + i.check.replace(/^./, (c) => c.toLowerCase()) : '';

    const comps = res.comps || [];
    $('foundTitle').textContent = `What we found (${comps.length} of ${res.looked_at || comps.length} looked at)`;
    $('comps').innerHTML = comps.length ? comps.map((c) => `
      <li><a href="${esc(c.url)}" target="_blank" rel="noopener">
        ${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'noimg'}))">` : '<span class="noimg"></span>'}
        <span class="ct"><p>${esc(c.title)}</p><small>${esc(c.source)}${c.where ? ' · ' + esc(c.where) : ''}</small></span>
        <span class="cp"><b>${money(c.price)}</b><span class="kind kind--${c.kind}">${c.kind}</span></span>
      </a></li>`).join('') : '<li class="empty">No close matches. Try different words below.</li>';
    const lis = [...$('comps').children];
    if (lis.length > 8) {
      lis.slice(8).forEach((li) => (li.hidden = true));
      const more = document.createElement('li');
      more.innerHTML = `<button type="button" class="link" style="margin:6px auto">Show all ${lis.length}</button>`;
      more.querySelector('button').onclick = () => { lis.forEach((li) => (li.hidden = false)); more.remove(); };
      $('comps').appendChild(more);
    }
    $('links').innerHTML = (res.links || []).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)}</a>`).join('');
    $('requery').value = res.query || '';
  }

  $('research').addEventListener('submit', (e) => {
    e.preventDefault(); const q = $('requery').value.trim(); if (!q || !current) return;
    $('requery').blur();
    run({ requery: q, info: { ...current.info, search_query: q }, thumbB64: currentThumb, photoUrl: $('resThumb').querySelector('img')?.src });
  });
  function newItem() {
    shots.length = 0; $('note').value = ''; $('typed').value = ''; renderShots();
    lastPriceScreen = 'capture'; show('capture');
  }
  $('another').addEventListener('click', newItem);

  /* ---------- history ---------- */
  function ago(iso) {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' hr ago';
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  async function loadHistory() {
    const ul = $('hist');
    if (!ul.children.length) ul.innerHTML = '<li class="empty">Loading…</li>';
    try {
      const list = await api('/api/history');
      $('histLead').textContent = list.length ? `Everything the team has priced. ${list.length} item${list.length > 1 ? 's' : ''}.` : 'Nothing yet. Price something and it shows up here.';
      ul.innerHTML = list.map((h) => `
        <li><button type="button" data-id="${esc(h.id)}">
          <span class="ht">${h.hasThumb ? `<img data-thumb="${esc(h.id)}" alt="">` : '?'}</span>
          <span class="hn"><p>${esc(cap(h.item))}</p><small>${esc(h.brand ? h.brand + ' · ' : '')}${ago(h.at)}${h.online ? ' · online ' + money(h.online) : ''}</small></span>
          <span class="hp">${h.store ? money(h.store) : '—'}</span>
        </button><button type="button" class="hdel" data-del="${esc(h.id)}" aria-label="Delete">×</button></li>`).join('');
      ul.querySelectorAll('img[data-thumb]').forEach(async (img) => {
        try {
          const r = await net(API + '/api/thumb/' + img.dataset.thumb, { headers: { authorization: 'Bearer ' + token } });
          if (!r.ok) return;
          const b = await r.blob();
          img.src = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });
        } catch {}
      });
      ul.querySelectorAll('button[data-id]').forEach((b) => b.addEventListener('click', async () => {
        try {
          const r = await api('/api/history/' + b.dataset.id);
          const src = b.querySelector('img')?.src || null;
          showResult(r, src && src.startsWith('data:') ? src : null);
        } catch (err) { alert(err.message); }
      }));
      ul.querySelectorAll('button[data-del]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('Delete this item from the history?')) return;
        try { await api('/api/history/' + b.dataset.del, null, 'DELETE'); b.closest('li').remove(); } catch (err) { alert(err.message); }
      }));
    } catch (err) { ul.innerHTML = `<li class="empty">${esc(err.message)}</li>`; }
  }

  /* ---------- add to home screen tip (iPhone Safari only, once) ---------- */
  function maybeA2HS() {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (ios && !standalone && !localStorage.getItem('lf-a2hs')) { $('a2hs').hidden = false; document.body.classList.add('has-a2hs'); }
  }
  $('a2hsClose').addEventListener('click', () => { $('a2hs').hidden = true; localStorage.setItem('lf-a2hs', '1'); document.body.classList.remove('has-a2hs'); });
})();
