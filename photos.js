// Google Photos: sign-in by redirect, one album per exhibit or museum visit, upload queue.
const Photos = (() => {
  const API = 'https://photoslibrary.googleapis.com/v1';
  const SCOPES = 'https://www.googleapis.com/auth/photoslibrary.appendonly https://www.googleapis.com/auth/photoslibrary.edit.appcreateddata';
  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const clientId = () => localStorage.getItem('clientId') || '';
  const token = () => (Number(localStorage.getItem('tokenExpires')) > Date.now() ? localStorage.getItem('token') : '');
  const forget = () => { localStorage.removeItem('token'); localStorage.removeItem('tokenExpires'); };

  function signIn() {
    const state = crypto.randomUUID();
    localStorage.setItem('oauthState', state);
    localStorage.setItem('returnTo', location.hash || '#/');
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: clientId(), redirect_uri: redirectUri(), response_type: 'token', scope: SCOPES, state,
    }));
  }

  // Called once at startup, before the router looks at the address.
  function finishSignIn() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('access_token') && !p.has('error')) return null;
    const ok = p.get('state') === localStorage.getItem('oauthState') && p.has('access_token');
    localStorage.removeItem('oauthState');
    if (ok) {
      localStorage.setItem('token', p.get('access_token'));
      localStorage.setItem('tokenExpires', Date.now() + (Number(p.get('expires_in') || 3600) - 60) * 1000);
    }
    history.replaceState(null, '', location.pathname + (localStorage.getItem('returnTo') || '#/'));
    return ok ? 'ok' : (p.get('error') || 'Sign-in did not finish');
  }

  async function call(url, opts) {
    const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token(), ...opts.headers } });
    if (r.status === 401) forget();
    if (!r.ok) {
      const e = new Error('Google Photos said ' + r.status + ': ' + (await r.text()).slice(0, 200));
      e.status = r.status;
      throw e;
    }
    return r;
  }
  const json = (url, body, method = 'POST') =>
    call(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());

  const niceDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const albumTitle = w => [[w.museum, w.exhibit].filter(Boolean).join(': '), w.city, niceDate(w.date)].filter(Boolean).join(', ').slice(0, 500);
  const describe = (w, isCard) => [
    isCard ? 'Info card' : '', w.title, w.artist, [w.year, w.medium].filter(Boolean).join(', '),
    w.exhibit ? 'Exhibit: ' + w.exhibit : '', [w.museum, w.city].filter(Boolean).join(', '), w.notes,
  ].filter(Boolean).join('\n').slice(0, 999);

  async function albumFor(w) {
    const key = albumTitle(w).toLowerCase();
    let id = await Store.get('albums', key);
    if (!id) {
      id = (await json(API + '/albums', { album: { title: albumTitle(w) } })).id;
      await Store.put('albums', id, key);
    }
    return { id, key };
  }

  async function upload(w, blob, isCard, retried) {
    const album = await albumFor(w);
    const uploadToken = await (await call(API + '/uploads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Goog-Upload-Content-Type': blob.type || 'image/jpeg', 'X-Goog-Upload-Protocol': 'raw' },
      body: blob,
    })).text();
    try {
      const res = await json(API + '/mediaItems:batchCreate', {
        albumId: album.id,
        newMediaItems: [{ description: describe(w, isCard), simpleMediaItem: { uploadToken, fileName: (isCard ? 'card-' : 'art-') + w.id + '.jpg' } }],
      });
      const item = res.newMediaItemResults && res.newMediaItemResults[0];
      if (!item || !item.mediaItem) throw new Error('Google Photos did not accept a photo: ' + ((item && item.status && item.status.message) || 'unknown reason'));
      return item.mediaItem.id;
    } catch (e) {
      // The album may have been deleted in Google Photos; make a fresh one once.
      if (!retried && (e.status === 400 || e.status === 404)) {
        await Store.del('albums', album.key);
        return upload(w, blob, isCard, true);
      }
      throw e;
    }
  }

  const waiting = w => (w.art && !w.artId) || (w.card && !w.cardId) || w.descDirty;

  // Re-read before writing so an edit made during an upload is not overwritten.
  async function patchWork(id, change) {
    const w = await Store.get('works', id);
    if (w) await Store.put('works', change(w) || w);
  }

  let running = null;
  function sync(shrink) {
    if (running) return running;
    running = (async () => {
      for (;;) {
        if (!token() || !navigator.onLine) return;
        const w = (await Store.all('works')).find(waiting);
        if (!w) return;
        for (const [field, idField] of [['art', 'artId'], ['card', 'cardId']]) {
          if (!w[field] || w[idField]) continue;
          const mediaId = await upload(w, w[field], field === 'card');
          const small = await shrink(w[field]).catch(() => null);
          await patchWork(w.id, cur => {
            if (cur.rev[field] !== w.rev[field]) return; // photo was replaced meanwhile
            cur[idField] = mediaId;
            if (small) cur[field] = small;
          });
        }
        if (w.descDirty) {
          for (const [idField, isCard] of [['artId', false], ['cardId', true]]) {
            if (!w[idField]) continue;
            await json(API + '/mediaItems/' + w[idField] + '?updateMask=description', { description: describe(w, isCard) }, 'PATCH')
              .catch(e => { if (e.status !== 404 && e.status !== 400) throw e; });
          }
          await patchWork(w.id, cur => { if (cur.rev.text === w.rev.text) cur.descDirty = false; });
        }
      }
    })().finally(() => { running = null; });
    return running;
  }

  return { clientId, token, signIn, finishSignIn, redirectUri, sync, waiting, forget };
})();
