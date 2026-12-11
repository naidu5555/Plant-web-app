/* Client-side parts: greeting, My Garden, reminders, webcam. Plants/reminders live in this browser's
   localStorage (nothing is sent to the server except the photo you analyse). */
const PC = (() => {
  const KEY = 'pc_data_v1';
  const load = () => { try { return Object.assign({ name: 'Grower', plants: [], reminders: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
                       catch (e) { return { name: 'Grower', plants: [], reminders: [] }; } };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { alert('Browser storage is full. Delete some plants or scans.'); } };
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const fmt = d => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const today0 = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const pretty = l => { const [c, ...r] = l.split('___'); const cond = (r[0] || '').replace(/_/g, ' ');
    return [c.replace(/_/g, ' '), cond ? cond[0].toUpperCase() + cond.slice(1) : '']; };
  const prettyName = l => pretty(l).filter(Boolean).join(' - ');
  const health = p => { const d = p.history[0]; if (!d) return ['unscanned', 'Not scanned'];
    if (d.tier === 'likely') return d.label.endsWith('___healthy') ? ['healthy', 'Healthy'] : ['attention', 'Needs attention'];
    return ['check', 'Check again']; };
  const dueText = s => { const n = Math.round((parse(s) - today0()) / 864e5), d = parse(s);
    if (n < 0) return `Overdue since ${d.getDate()} ${MONTHS[d.getMonth()]}`; if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow';
    return `In ${n} days (${d.getDate()} ${MONTHS[d.getMonth()]})`; };
  const nextRem = (d, plantId) => d.reminders.filter(r => !plantId || r.plantId === plantId).sort((a, b) => a.next.localeCompare(b.next))[0];

  function common() {
    const d = load(); const a = $('#avatar'); if (a) a.textContent = (d.name || '?')[0].toUpperCase();
  }

  function plantCard(p, d) {
    const [hc, hl] = health(p); const photo = (p.history.find(h => h.photo) || {}).photo || p.photo;
    const r = nextRem(d, p.id);
    return `<div class="plant" data-id="${p.id}">${photo ? `<img src="${photo}" alt="">` : '<div style="height:100%;display:grid;place-items:center;font-size:40px">🌿</div>'}
      <div class="shade"></div><span class="tag hp ${hc}">${hl}</span>
      <div class="nm">${esc(p.name)}<small>${r ? esc(r.title) + ': ' + dueText(r.next) : (p.history[0] ? 'Scanned ' + fmt(new Date(p.history[0].ts)) : 'Not scanned yet')}</small></div></div>`;
  }

  function thumb(src, max = 320) {
    return new Promise(res => { const im = new Image(); im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.8)); }; im.onerror = () => res(null); im.src = src; });
  }
  const fileToURL = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });

  function homeInit(tips) {
    common(); const d = load();
    $('#uname').textContent = d.name;
    const t = new Date(); const h = t.getHours();
    $('#today').textContent = `${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'} - ${fmt(t)}`;
    const day = Math.floor((t - new Date(t.getFullYear(), 0, 0)) / 864e5);
    $('#daily-tip').textContent = tips[day % tips.length];
    const row = $('#plants-row');
    row.innerHTML = d.plants.length ? d.plants.map(p => plantCard(p, d)).join('') :
      '<div class="glass pad empty" style="width:100%"><div class="big">🌿</div><b>No plants yet</b><p>Diagnose a leaf and save it to start tracking its health.</p><a class="btn lime" href="/diagnose">Diagnose a plant</a></div>';
    row.querySelectorAll('.plant').forEach(el => el.onclick = () => location.href = '/garden#' + el.dataset.id);
    const r = nextRem(d);
    if (r) { const p = d.plants.find(x => x.id === r.plantId);
      $('#next-rem').innerHTML = `<h3 class="sec">Next reminder</h3><a class="glass pad rem ${r.next < iso(today0()) ? 'late' : ''}" href="/reminders" style="margin-top:0"><span>⏰</span><span class="t"><b>${esc(r.title)}</b><small>${[p && esc(p.name), dueText(r.next)].filter(Boolean).join(' - ')}</small></span></a>`; }
  }

  function diagnoseInit() {
    common();
    const form = $('#f'), input = $('#image'), pv = $('#pv'), ph = $('#ph'), cam = $('#cam'), go = $('#go'), snap = $('#snap');
    let stream = null;
    const stop = () => { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } cam.hidden = true; snap.hidden = true; go.hidden = false; };
    const showFile = f => { if (!f) return; stop(); pv.src = URL.createObjectURL(f); pv.hidden = false; ph.hidden = true; };
    const setFile = f => { const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files; showFile(f); };
    $('#btn-up').onclick = () => input.click();
    input.onchange = () => showFile(input.files[0]);
    $('#shot').onchange = e => { if (e.target.files[0]) setFile(e.target.files[0]); };
    $('#btn-phone').onclick = () => $('#shot').click();
    $('#btn-cam').onclick = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alert('This browser cannot open a camera here. Use Upload instead.'); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
      catch (e) { alert('Camera not available or permission denied. Use Upload instead.'); return; }
      cam.srcObject = stream; cam.hidden = false; pv.hidden = true; ph.hidden = true; snap.hidden = false; go.hidden = true;
    };
    snap.onclick = () => {
      const c = document.createElement('canvas'); c.width = cam.videoWidth; c.height = cam.videoHeight;
      c.getContext('2d').drawImage(cam, 0, 0); c.toBlob(b => { if (b) { setFile(new File([b], 'webcam.jpg', { type: 'image/jpeg' })); } }, 'image/jpeg', 0.92);
    };
    form.addEventListener('submit', () => { stop(); $('#scan').hidden = false; $('#status').hidden = false; go.disabled = true; go.textContent = 'Analysing…'; });
    const res = $('#result'); if (res) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const sv = $('#save-garden');
    if (sv) sv.onclick = async () => {
      const d = load(); const target = new URLSearchParams(location.search).get('plant');
      const label = res.dataset.label, crop = pretty(label)[0];
      let plant = d.plants.find(p => p.id === target);
      if (!plant) { plant = d.plants.find(p => p.name.toLowerCase() === crop.toLowerCase());   // same crop -> same plant
        if (!plant) { plant = { id: uid(), name: crop, created: Date.now(), photo: null, history: [] }; d.plants.unshift(plant); } }
      const photo = await thumb(pv.src);
      plant.history.unshift({ id: uid(), label, conf: +res.dataset.conf, tier: res.dataset.tier, ts: Date.now(), photo });
      save(d); sv.textContent = '✔ Saved to My Garden'; sv.disabled = true; setTimeout(() => location.href = '/garden#' + plant.id, 700);
    };
  }

  function gardenInit() {
    common();
    const grid = $('#garden-grid'), empty = $('#garden-empty'), det = $('#plant-detail');
    function render() {
      const d = load(); empty.hidden = d.plants.length > 0;
      grid.innerHTML = d.plants.map(p => plantCard(p, d)).join('');
      grid.querySelectorAll('.plant').forEach(el => el.onclick = () => { location.hash = el.dataset.id; });
      showDetail();
    }
    function showDetail() {
      const id = location.hash.slice(1); const d = load(); const p = d.plants.find(x => x.id === id);
      if (!p) { det.innerHTML = ''; return; }
      const [hc, hl] = health(p);
      det.innerHTML = `<section class="glass pad"><h2 style="margin:0">${esc(p.name)}</h2><span class="hp ${hc}">${hl}</span>
        <p><a class="btn lime" href="/diagnose?plant=${p.id}">Scan this plant</a>
        <button class="btn ghost" id="pd-rename" type="button">Rename</button>
        <button class="btn danger" id="pd-del" type="button">Delete plant</button></p>
        <h4>Scan history</h4>${p.history.length ? p.history.map(h => `<div class="rem" style="margin-top:8px">
          ${h.photo ? `<img src="${h.photo}" style="width:56px;height:56px;border-radius:12px;object-fit:cover" alt="">` : ''}
          <span class="t"><b>${esc(prettyName(h.label))}</b><small>${h.conf}% - ${h.tier === 'likely' ? 'likely' : h.tier === 'possible' ? 'possible' : 'not sure'} - ${fmt(new Date(h.ts))}</small></span>
          <button type="button" data-del="${h.id}" title="Delete this scan">🗑</button></div>`).join('') : '<p class="muted-w">No scans yet.</p>'}</section>`;
      $('#pd-rename').onclick = () => { const n = prompt('Rename plant', p.name); if (n && n.trim()) { p.name = n.trim(); save(d); render(); } };
      $('#pd-del').onclick = () => { if (confirm(`Delete ${p.name}? Its photos, scan history and reminders will be removed.`)) {
        d.plants = d.plants.filter(x => x.id !== p.id); d.reminders = d.reminders.filter(r => r.plantId !== p.id); save(d); location.hash = ''; render(); } };
      det.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { p.history = p.history.filter(h => h.id !== b.dataset.del); save(d); render(); });
    }
    $('#add-plant').onsubmit = async e => { e.preventDefault(); const d = load(); const f = $('#np-photo').files[0];
      const photo = f ? await thumb(await fileToURL(f)) : null;
      d.plants.unshift({ id: uid(), name: $('#np-name').value.trim() || 'My plant', created: Date.now(), photo, history: [] });
      save(d); e.target.reset(); render(); };
    window.addEventListener('hashchange', showDetail);
    render();
  }

  function remindersInit() {
    common(); const list = $('#rem-list'), sel = $('#r-plant'); const d0 = load();
    d0.plants.forEach(p => sel.insertAdjacentHTML('beforeend', `<option value="${p.id}">${esc(p.name)}</option>`));
    $('#r-date').value = iso(new Date());
    function render() {
      const d = load(); const rs = [...d.reminders].sort((a, b) => a.next.localeCompare(b.next));
      list.innerHTML = rs.length ? rs.map(r => { const p = d.plants.find(x => x.id === r.plantId);
        const late = r.next < iso(today0());
        return `<div class="glass rem ${late ? 'late' : ''}"><button type="button" data-done="${r.id}" title="Mark done">✔</button>
          <span class="t"><b>${esc(r.title)}</b><small>${[p && esc(p.name), dueText(r.next), r.repeat > 0 ? (r.repeat === 1 ? 'every day' : 'every ' + r.repeat + ' days') : null].filter(Boolean).join(' - ')}</small></span>
          <button type="button" data-rm="${r.id}" title="Delete">🗑</button></div>`; }).join('') :
        '<div class="glass pad empty"><div class="big">⏰</div><b>No reminders yet</b><p>Add reminders to water, inspect or re-scan your plants.</p></div>';
      list.querySelectorAll('[data-done]').forEach(b => b.onclick = () => { const d = load(); const r = d.reminders.find(x => x.id === b.dataset.done);
        if (r.repeat > 0) { const n = today0(); n.setDate(n.getDate() + r.repeat); r.next = iso(n); } else d.reminders = d.reminders.filter(x => x !== r); save(d); render(); });
      list.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { const d = load(); d.reminders = d.reminders.filter(x => x.id !== b.dataset.rm); save(d); render(); });
    }
    $('#rem-form').onsubmit = e => { e.preventDefault(); const d = load();
      d.reminders.push({ id: uid(), title: $('#r-title').value.trim() || 'Reminder', plantId: sel.value || null, repeat: +$('#r-repeat').value, next: $('#r-date').value });
      save(d); e.target.reset(); $('#r-date').value = iso(new Date()); render(); };
    render();
  }

  function settingsInit() {
    common(); const d = load(); $('#name-in').value = d.name;
    $('#name-save').onclick = () => { const d2 = load(); d2.name = $('#name-in').value.trim() || 'Grower'; save(d2); common(); alert('Saved'); };
    $('#wipe').onclick = () => { if (confirm('Delete every plant, scan photo and reminder from this browser? This cannot be undone.')) { const d2 = load(); d2.plants = []; d2.reminders = []; save(d2); alert('All data deleted'); } };
  }

  document.addEventListener('DOMContentLoaded', common);
  return { homeInit, diagnoseInit, gardenInit, remindersInit, settingsInit };
})();
