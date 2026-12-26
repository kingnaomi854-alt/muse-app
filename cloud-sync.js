(() => {
  const gate = document.querySelector('#cloud-gate');
  const form = document.querySelector('#cloud-login-form');
  const emailInput = document.querySelector('#cloud-email');
  const passwordInput = document.querySelector('#cloud-password');
  const message = document.querySelector('#cloud-message');
  const submitButton = form.querySelector('button[type="submit"]');
  const background = [...document.body.children].filter(element => element !== gate);
  const config = window.MUSE_SUPABASE_CONFIG || {};
  const imageBucket = 'muse-images';
  const signedUrlCache = new Map();
  let client = null;
  let user = null;

  function setLocked(locked) {
    gate.hidden = !locked;
    background.forEach(element => { element.inert = locked; });
  }

  function showMessage(text) {
    message.textContent = text;
    message.hidden = !text;
  }

  function normalizeArchive(archive) {
    const value = archive && typeof archive === 'object' ? JSON.parse(JSON.stringify(archive)) : {};
    for (const collection of ['wishlist', 'wardrobe', 'inspiration']) {
      if (!Array.isArray(value[collection])) value[collection] = [];
    }
    return value;
  }

  function initialArchive() {
    if (window.MUSE_PUBLISHED_ARCHIVE && typeof window.MUSE_PUBLISHED_ARCHIVE === 'object') {
      return normalizeArchive(window.MUSE_PUBLISHED_ARCHIVE);
    }
    try {
      const local = localStorage.getItem('muse-style-archive-v1');
      if (local) return normalizeArchive(JSON.parse(local));
    } catch (error) {
      console.error('Could not read the local archive for its first sync.', error);
    }
    return normalizeArchive(null);
  }

  function imageExtension(blob) {
    const type = (blob.type || 'image/png').toLowerCase();
    return ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/avif':'avif'})[type] || 'img';
  }

  async function uploadLocalImage(reference, collection, item, ownerId) {
    let blob;
    if (reference.startsWith('data:')) {
      const response = await fetch(reference);
      if (!response.ok) throw new Error(`Could not read the image for ${item.name || item.title || 'an item'}.`);
      blob = await response.blob();
    } else {
      const key = reference.slice('muse-image:'.length);
      if (typeof window.MUSE_LOCAL_IMAGE_BLOB !== 'function') {
        throw new Error('The saved photo could not be opened from this browser.');
      }
      blob = await window.MUSE_LOCAL_IMAGE_BLOB(key);
      if (!blob) throw new Error(`The saved photo for ${item.name || item.title || 'an item'} is missing from this browser.`);
    }

    const itemId = String(item.id || Date.now()).replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${ownerId}/${collection}/${itemId}.${imageExtension(blob)}`;
    const { error } = await client.storage.from(imageBucket).upload(path, blob, {
      upsert: true,
      contentType: blob.type || 'image/png'
    });
    if (error) throw error;
    return `muse-storage:${path}`;
  }

  async function prepareArchive(archive, ownerId) {
    const snapshot = normalizeArchive(archive);
    for (const collection of ['wishlist', 'wardrobe', 'inspiration']) {
      for (const item of snapshot[collection]) {
        const reference = String(item.image || '');
        if (reference.startsWith('data:') || reference.startsWith('muse-image:')) {
          item.image = await uploadLocalImage(reference, collection, item, ownerId);
        } else if (reference.startsWith('muse-storage:')) {
          const path = reference.slice('muse-storage:'.length);
          if (!path.startsWith(`${ownerId}/`)) {
            throw new Error('A saved photo does not belong to this account, so it was not synced.');
          }
        }
      }
    }
    return snapshot;
  }

  async function saveArchive(archive) {
    if (!client || !user) throw new Error('Sign in before syncing your archive.');
    const snapshot = await prepareArchive(archive, user.id);
    const { error } = await client.from('muse_archive').upsert({
      user_id: user.id,
      archive: snapshot,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (error) throw error;
    signedUrlCache.clear();
    return snapshot;
  }

  async function signedImage(path) {
    if (!user || !path.startsWith(`${user.id}/`)) {
      throw new Error('This photo is not available to the signed-in account.');
    }
    const cached = signedUrlCache.get(path);
    if (cached && cached.expiresAt > Date.now()) return cached.url;
    const { data, error } = await client.storage.from(imageBucket).createSignedUrl(path, 3600);
    if (error) throw error;
    signedUrlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + 3500000 });
    return data.signedUrl;
  }

  async function activate(session) {
    user = session.user;
    showMessage('Loading your private archive…');
    const { data, error } = await client.from('muse_archive')
      .select('archive')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;

    let archive;
    if (data) {
      archive = normalizeArchive(data.archive);
    } else {
      archive = await saveArchive(initialArchive());
    }

    setLocked(false);
    showMessage('');
    window.dispatchEvent(new CustomEvent('muse:archive-loaded', { detail: { archive } }));
  }

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) throw error;
    user = null;
    signedUrlCache.clear();
    document.querySelector('#app').innerHTML = '';
    document.querySelector('#drawer').innerHTML = '';
    document.querySelector('#modal-root').innerHTML = '';
    setLocked(true);
    passwordInput.value = '';
    showMessage('');
  }

  window.MUSE_CLOUD = { saveArchive, signedImage, signOut };

  document.addEventListener('click', event => {
    if (event.target.closest('#cloud-sign-out')) {
      signOut().catch(error => showMessage(`Could not sign out: ${error.message}`));
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!client) return;
    submitButton.disabled = true;
    showMessage('Signing in…');
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: emailInput.value.trim(),
        password: passwordInput.value
      });
      if (error) throw error;
      await activate(data.session);
    } catch (loadError) {
      console.error('Archive sign-in or loading failed.', loadError);
      showMessage(`Sign-in or archive loading failed: ${loadError.message}`);
      submitButton.disabled = false;
      return;
    }
    passwordInput.value = '';
    submitButton.disabled = false;
  });

  async function start() {
    setLocked(true);
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      showMessage('The sign-in service could not load. Check your internet connection and reload.');
      submitButton.disabled = true;
      return;
    }
    if (!config.url || config.url.includes('PASTE_') || !config.publishableKey || config.publishableKey.includes('PASTE_')) {
      showMessage('Add your Project URL and Publishable key to supabase-config.js to enable sign-in.');
      submitButton.disabled = true;
      return;
    }

    client = window.supabase.createClient(config.url, config.publishableKey);
    const { data, error } = await client.auth.getSession();
    if (error) {
      showMessage(`Could not check your sign-in: ${error.message}`);
      return;
    }
    if (!data.session) {
      showMessage('');
      emailInput.focus();
      return;
    }
    try {
      await activate(data.session);
    } catch (loadError) {
      showMessage(`Could not load or sync your archive: ${loadError.message}`);
    }
  }

  start().catch(error => {
    console.error('Could not start private archive sign-in.', error);
    showMessage(`Could not start sign-in: ${error.message}`);
  });
})();
