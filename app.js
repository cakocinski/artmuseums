const app = document.getElementById('app');
let urls = [];
let syncError = '';

// ---------- helpers ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el[k] = v;
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat(Infinity).filter(k => k !== false && k != null && k !== ''));
  return el;
}
const blobUrl = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
const same = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const dayLabel = d => (d === today() ? 'today' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
const count = n => n + (n === 1 ? ' work' : ' works');
const back = (href, text) => h('a', { class: 'back', href }, text);

async function scaled(blob, max, gray) {
  const img = new Image();
  const u = URL.createObjectURL(blob);
  try {
    img.src = u;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = h('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    const g = c.getContext('2d');
    if (gray) g.filter = 'grayscale(1) contrast(1.2)';
    g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not resize photo'))), 'image/jpeg', 0.9));
  } finally { URL.revokeObjectURL(u); }
}

let reader;
async function readCard(blob) {
  if (!reader) {
    const base = new URL('vendor/', location.href).href;
    reader = Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base.slice(0, -1) })
      .catch(e => { reader = null; throw e; });
  }
  const { data } = await (await reader).recognize(await scaled(blob, 1800, true));
  return data.text;
}

async function syncNow() {
  syncError = '';
  try { await Photos.sync(b => scaled(b, 1600)); }
  catch (e) { syncError = e.message; }
  if (!location.hash.startsWith('#/work')) render(); else updateBanner();
}

async function banner() {
  const n = (await Store.all('works')).filter(Photos.waiting).length;
  const box = h('div', { id: 'banner' });
  if (!n && !syncError) return box;
  box.className = 'banner';
  box.append(h('span', {}, n ? count(n) + ' waiting for Google Photos.' : ''));
  if (syncError) box.append(h('span', {}, syncError));
  if (!Photos.clientId()) box.append(h('a', { href: '#/settings' }, 'Set up Google Photos'));
  else if (!navigator.onLine) box.append(h('span', {}, 'Will upload when you have signal.'));
  else if (!Photos.token()) box.append(h('button', { type: 'button', class: 'pill', onclick: Photos.signIn }, 'Sign in to Google and upload'));
  else box.append(h('button', { type: 'button', class: 'pill', onclick: syncNow }, 'Upload now'));
  return box;
}
async function updateBanner() {
  const old = document.getElementById('banner');
  if (old) old.replaceWith(await banner());
}

// ---------- places ----------
async function openPlace(type, exhibit, museum, city) {
  const found = (await Store.all('places')).find(p => p.type === type && same(p.exhibit, exhibit) && same(p.museum, museum) && same(p.city, city));
  const place = found || { id: crypto.randomUUID(), type, exhibit: exhibit.trim(), museum: museum.trim(), city: city.trim() };
  place.lastUsed = Date.now();
  await Store.put('places', place);
  location.hash = '#/place/' + place.id;
}

// ---------- screens ----------
const icon = paths => {
  const s = h('span', { 'aria-hidden': 'true' });
  s.innerHTML = `<svg width="72" height="60" viewBox="0 0 72 60" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  return s;
};

async function home() {
  return [
    h('div', {}, h('h1', {}, 'My art sketchbook'), h('p', { class: 'sub' }, 'What are you looking at today?')),
    h('a', { class: 'tile', href: '#/exhibits' },
      icon('<g stroke="#A8452B"><path d="M6 8l27-2 1 36-27 1z"/><path d="M12 33l7-10 5 7 3-4 4 7"/><path d="M41 16l25 2-2 33-24-1z"/><circle cx="53" cy="29" r="5"/><path d="M45 45c5-8 11-8 15 0"/></g>'),
      h('span', { class: 'name' }, 'Gallery Exhibit'), h('span', { class: 'small' }, 'Jump back into a show')),
    h('a', { class: 'tile', href: '#/museums' },
      icon('<g stroke="#2F4F6F"><path d="M6 20L36 5l30 15z"/><path d="M12 25v24M24 25v24M36 25v24M48 25v24M60 25v24"/><path d="M7 52l58-1M4 57h64"/></g>'),
      h('span', { class: 'name' }, 'Museum'), h('span', { class: 'small' }, 'Add a work to a museum visit')),
    await banner(),
    h('div', { class: 'rule bottom center' }, h('h3', {}, 'Look back through'),
      h('div', { class: 'row' }, h('a', { class: 'pill', href: '#/by-museum' }, 'By museum'), h('a', { class: 'pill', href: '#/by-artist' }, 'By artist')),
      h('a', { class: 'small', href: '#/settings' }, 'Google Photos settings')),
  ];
}

async function placeList(isExhibit) {
  const places = (await Store.all('places')).sort((a, b) => b.lastUsed - a.lastUsed);
  const works = await Store.all('works');
  let items = places.filter(p => p.type === 'exhibit');
  if (!isExhibit) {
    // Every museum visited, including ones reached through an exhibit.
    items = places.filter((p, i) => places.findIndex(q => same(q.museum, p.museum) && same(q.city, p.city)) === i);
  }
  const cards = items.map(p => {
    const mine = works.filter(w => (isExhibit ? w.placeId === p.id : same(w.museum, p.museum) && same(w.city, p.city)));
    const last = mine.map(w => w.date).sort().pop();
    return h('button', { type: 'button', class: 'card', onclick: () => openPlace(isExhibit ? 'exhibit' : 'museum', isExhibit ? p.exhibit : '', p.museum, p.city) },
      h('span', { class: 'name' }, isExhibit ? p.exhibit : p.museum),
      h('span', {}, isExhibit ? [p.museum, p.city].filter(Boolean).join(', ') : p.city),
      h('span', { class: 'small' }, last ? dayLabel(last) + ', ' + count(mine.length) : 'No works yet'));
  });
  const field = (label, name) => h('label', {}, label, h('input', { name, required: '', autocapitalize: 'words' }));
  const form = h('form', { class: 'rule bottom' },
    h('h2', {}, isExhibit ? 'A new exhibit' : 'A new museum'),
    isExhibit && field('Exhibit name', 'exhibit'), field('Museum name', 'museum'), field('City', 'city'),
    h('button', { class: 'btn' }, isExhibit ? 'Start exhibit' : 'Start visit'));
  form.onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    if (Object.values(v).every(s => s.trim())) openPlace(isExhibit ? 'exhibit' : 'museum', v.exhibit || '', v.museum, v.city);
  };
  return [
    back('#/', 'Back to home'),
    h('h1', {}, isExhibit ? 'Gallery Exhibit' : 'Museum'),
    h('p', { class: 'sub' }, cards.length ? (isExhibit ? 'Recent shows, newest first' : 'Recent museums, newest first') : 'Nothing here yet. Start your first one below.'),
    ...cards, form,
  ];
}

// Add a new work (place) or edit a saved one (work).
async function workForm(place, work) {
  const key = work ? 'work:' + work.id : 'place:' + place.id;
  const where = work || place;
  const draft = (await Store.get('drafts', key)) || (work
    ? { title: work.title, artist: work.artist, year: work.year, medium: work.medium, notes: work.notes, art: work.art, card: work.card, changed: {} }
    : { title: '', artist: '', year: '', medium: '', notes: '', changed: {} });
  // Saved as you go, in case iOS reloads the app while the camera is open.
  let done = false;
  const keep = () => (done ? Promise.resolve() : Store.put('drafts', draft, key));
  const status = h('p', { class: 'status', role: 'status' });
  const raw = h('details', { class: 'small' });
  raw.hidden = true;

  const inputs = {};
  const field = (label, name, area) => {
    inputs[name] = h(area ? 'textarea' : 'input', { name, oninput: e => { draft[name] = e.target.value; keep(); } });
    inputs[name].value = draft[name] || '';
    return h('label', {}, label, inputs[name]);
  };

  const photo = (label, name) => {
    const img = h('img', { alt: label });
    const show = () => { if (draft[name]) { img.src = blobUrl(draft[name]); slot.append(img); slot.append(input); } };
    const input = h('input', { type: 'file', accept: 'image/*', 'aria-label': label });
    const slot = h('div', { class: 'photo' }, label, input);
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      draft[name] = file;
      draft.changed[name] = true;
      show();
      await keep();
      if (name !== 'card') return;
      status.textContent = 'Reading the card…';
      try {
        const text = await readCard(file);
        if (done || draft.card !== file) return;
        const guess = parseLabel(text);
        let filled = 0;
        for (const k of ['title', 'artist', 'year', 'medium']) {
          if (guess[k] && !inputs[k].value.trim()) { inputs[k].value = draft[k] = guess[k]; filled++; }
        }
        await keep();
        status.textContent = filled ? 'Read from the card. Please check.'
          : text.trim() ? 'Read the card, but did not fill any empty fields.' : 'Could not read this card. Try again closer and straight on.';
        raw.replaceChildren(h('summary', {}, 'All the text found on the card'), h('pre', {}, text));
        raw.hidden = !text.trim();
      } catch (e) {
        status.textContent = 'The card reader could not run. Your photo is kept; type the details.';
      }
    };
    show();
    return slot;
  };

  async function save() {
    if (!draft.art && !draft.card && !draft.title.trim() && !draft.artist.trim() && !draft.notes.trim()) {
      status.textContent = 'Add a photo, title, artist or note first.';
      status.scrollIntoView({ block: 'center' });
      return false;
    }
    done = true;
    const cur = work && (await Store.get('works', work.id));
    const w = cur || {
      id: crypto.randomUUID(), placeId: place.id, exhibit: place.exhibit, museum: place.museum, city: place.city,
      date: today(), created: Date.now(), rev: { art: 0, card: 0, text: 0 },
    };
    const textChanged = ['title', 'artist', 'year', 'medium', 'notes'].some(k => (w[k] || '') !== (draft[k] || '').trim());
    for (const k of ['title', 'artist', 'year', 'medium', 'notes']) w[k] = (draft[k] || '').trim();
    if (textChanged) { w.rev.text++; if (w.artId || w.cardId) w.descDirty = true; }
    for (const [k, id] of [['art', 'artId'], ['card', 'cardId']]) {
      if (draft.changed[k]) { w[k] = draft[k]; w[id] = null; w.rev[k]++; }
    }
    try { await Store.put('works', w); }
    catch (e) { done = false; status.textContent = 'Could not save. Your phone may be out of space.'; return false; }
    await Store.del('drafts', key);
    navigator.storage?.persist?.();
    if (Photos.token()) syncNow();
    return true;
  }

  const listHref = !place ? '#/by-museum' : place.type === 'exhibit' ? '#/exhibits' : '#/museums';
  const earlier = work ? [] : (await Store.all('works')).filter(w => w.placeId === place.id).sort((a, b) => b.created - a.created);
  const saveBtn = h('button', { type: 'button', class: 'btn' }, work ? 'Save changes' : 'Save and add another');
  saveBtn.onclick = async () => {
    saveBtn.disabled = true;
    if (await save()) {
      if (work) location.hash = '#/by-museum';
      else { await render(); window.scrollTo(0, 0); document.querySelector('.status').textContent = 'Saved.'; }
    }
    saveBtn.disabled = false;
  };

  return [
    back(listHref, !place ? 'Back to my collection' : place.type === 'exhibit' ? 'Back to exhibits' : 'Back to museums'),
    h('div', {}, h('h1', {}, where.exhibit || where.museum),
      h('p', { class: 'small' }, (where.exhibit ? [where.museum, where.city] : [where.city]).filter(Boolean).join(', '))),
    h('div', { class: 'two' }, photo('Photo of artwork', 'art'), photo('Photo of info card', 'card')),
    status, raw,
    field('Title of work', 'title'), field('Artist', 'artist'),
    h('div', { class: 'two' }, field('Year', 'year'), field('Medium', 'medium')),
    field('Why it inspired me', 'notes', true),
    saveBtn,
    work && h('button', {
      type: 'button', class: 'btn plain', onclick: async () => {
        if (!confirm('Delete this work from the app? Photos already in Google Photos stay there.')) return;
        done = true;
        await Store.del('works', work.id);
        await Store.del('drafts', key);
        location.hash = '#/by-museum';
      },
    }, 'Delete this work'),
    await banner(),
    earlier.length ? h('div', { class: 'rule' }, h('h3', {}, 'Saved here: ' + earlier.length), grid(earlier)) : null,
  ];
}

const grid = works => h('div', { class: 'grid' }, works.map(w =>
  h('a', { class: 'thumb', href: '#/work/' + w.id },
    w.art || w.card ? h('img', { src: blobUrl(w.art || w.card), alt: '', loading: 'lazy' }) : h('span', { class: 'noimg' }),
    h('span', {}, w.title || 'Untitled'))));

async function browse(byArtist) {
  const works = (await Store.all('works')).sort((a, b) => b.created - a.created);
  const groups = new Map();
  for (const w of works) {
    const name = byArtist ? w.artist || 'Unknown artist' : [w.museum, w.city].filter(Boolean).join(', ');
    const sub = byArtist ? '' : (w.exhibit ? w.exhibit + ', ' : '') + dayLabel(w.date);
    const g = groups.get(name.toLowerCase()) || { name, subs: new Map() };
    groups.set(name.toLowerCase(), g);
    if (!g.subs.has(sub)) g.subs.set(sub, []);
    g.subs.get(sub).push(w);
  }
  let list = [...groups.values()];
  if (byArtist) list.sort((a, b) => a.name.localeCompare(b.name));
  return [
    back('#/', 'Back to home'),
    h('h1', {}, byArtist ? 'By artist' : 'By museum'),
    !list.length && h('p', { class: 'sub' }, 'Works you save will appear here.'),
    ...list.map(g => h('section', { class: 'rule' }, h('h2', {}, g.name),
      [...g.subs].map(([sub, ws]) => [sub && h('p', { class: 'sub' }, sub), grid(ws)]))),
  ];
}

async function settings() {
  const input = h('input', { autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
  input.value = Photos.clientId();
  return [
    back('#/', 'Back to home'),
    h('h1', {}, 'Google Photos'),
    h('p', {}, 'Paste the client ID from your Google Cloud project. The README in your GitHub project walks through it.'),
    h('label', {}, 'Client ID', input),
    h('p', { class: 'small' }, 'Redirect address to give Google: ', h('code', {}, Photos.redirectUri())),
    h('button', {
      type: 'button', class: 'btn', onclick: () => {
        localStorage.setItem('clientId', input.value.trim());
        if (input.value.trim()) Photos.signIn();
      },
    }, 'Save and sign in'),
    h('p', { class: 'small' }, Photos.token() ? 'Signed in.' : 'Not signed in.'),
    await banner(),
  ];
}

// ---------- router ----------
let turn = 0;
async function render() {
  const mine = ++turn;
  const [, route = '', id] = location.hash.split('/');
  const old = urls;
  urls = [];
  let nodes;
  if (route === 'exhibits') nodes = await placeList(true);
  else if (route === 'museums') nodes = await placeList(false);
  else if (route === 'place' && (await Store.get('places', id))) nodes = await workForm(await Store.get('places', id));
  else if (route === 'work' && (await Store.get('works', id))) nodes = await workForm(null, await Store.get('works', id));
  else if (route === 'by-museum') nodes = await browse(false);
  else if (route === 'by-artist') nodes = await browse(true);
  else if (route === 'settings') nodes = await settings();
  else nodes = await home();
  if (mine !== turn) return;
  app.replaceChildren(...nodes.filter(Boolean));
  old.forEach(URL.revokeObjectURL);
}

const signedIn = Photos.finishSignIn();
if (signedIn && signedIn !== 'ok') syncError = 'Google sign-in failed: ' + signedIn;
window.onhashchange = () => { render(); window.scrollTo(0, 0); };
window.ononline = () => syncNow();
window.onoffline = () => updateBanner();
render().then(() => { if (Photos.token()) syncNow(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
