const $ = id => document.getElementById(id);
const MB = 1024 * 1024, MAX_FILE = 50 * MB, MAX_SIDE = 2000;
const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const VIDEOS = ['video/mp4', 'video/webm', 'video/quicktime'];
const FILE_HELP = 'JPG, PNG, WebP, GIF, MP4, WebM or MOV, up to 50 MB. MP4 works best for video.';
let auth = {}, data = { projects: [], categories: [], enquiries: [], settings: {} }, editing = null, previewUrl = '';

const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
const isVideo = type => type.startsWith('video/');
function toast(message) {
  $('adminToast').textContent = message;
  $('adminToast').classList.add('show');
  setTimeout(() => $('adminToast').classList.remove('show'), 3500);
}
function message(id, text, error = false) {
  $(id).textContent = text;
  $(id).style.color = error ? '#ff9b9b' : 'var(--cyan)';
}
async function api(method, url, body) {
  const raw = body instanceof Blob;
  let response;
  try {
    response = await fetch(`api/${url}`, { method, body: body && (raw ? body : JSON.stringify(body)), headers: raw ? { 'content-type': 'application/octet-stream' } : {} });
  } catch { throw new Error('No connection. Check your internet and try again.'); }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error || 'The server did not respond correctly. Please try again.');
    error.status = response.status;
    if (response.status === 401 && !$('dashboard').hidden) { show('loginPanel'); message('loginMessage', error.message, true); }
    throw error;
  }
  return result;
}
async function busy(button, work) {
  const buttons = [...(button.closest('form') || button.parentElement).querySelectorAll('button')];
  buttons.forEach(item => { item.disabled = true; });
  try { return await work(); } finally { buttons.forEach(item => { item.disabled = false; }); }
}

/* Sign-in: the password is stretched here, so it never leaves this device. */
async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: new TextEncoder().encode(salt) }, base, 256);
  return toHex(new Uint8Array(bits));
}
const toHex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
function show(id) {
  for (const panel of ['starting', 'loginPanel', 'setupPanel', 'dashboard']) $(panel).hidden = panel !== id;
}
$('loginForm').addEventListener('submit', event => {
  event.preventDefault();
  message('loginMessage', 'Signing in…');
  busy(event.submitter, async () => {
    try {
      await api('POST', 'login', { email: $('loginEmail').value, key: await deriveKey($('loginPassword').value, auth.salt) });
      $('loginForm').reset(); message('loginMessage', '');
      await openDashboard();
    } catch (error) { message('loginMessage', error.message, true); }
  });
});
$('setupForm').addEventListener('submit', event => {
  event.preventDefault();
  message('setupMessage', 'Saving…');
  busy(event.submitter, async () => {
    try {
      const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
      await api('POST', 'setup', { code: $('setupCode').value.trim(), email: $('setupEmail').value, salt, key: await deriveKey($('setupPassword').value, salt) });
      auth = { ready: true, salt };
      $('setupForm').reset(); message('setupMessage', '');
      await openDashboard();
    } catch (error) { message('setupMessage', error.message, true); }
  });
});
$('showSetup').addEventListener('click', () => { $('setupTitle').textContent = 'Reset your password'; show('setupPanel'); });
$('showLogin').addEventListener('click', () => show('loginPanel'));
$('logoutButton').addEventListener('click', async () => {
  try { await api('POST', 'logout', {}); } catch (error) { if (error.status !== 401) return toast(error.message); }
  resetForm(); show('loginPanel');
});

/* Dashboard */
async function openDashboard() { await refresh(); show('dashboard'); }
async function refresh() {
  data = await api('GET', 'admin');
  const published = data.projects.filter(project => project.published).length;
  $('publishedCount').textContent = published;
  $('draftCount').textContent = data.projects.length - published;
  $('storageUsed').textContent = `${Math.ceil(data.storage.used / MB)} MB`;
  $('storageTotal').textContent = `Used of ${Math.round(data.storage.total / MB)} MB`;
  const selected = $('projectCategory').value;
  $('projectCategory').innerHTML = '<option value="">Choose a category</option>' + data.categories.map(item => `<option value="${item.id}">${esc(item.name)}</option>`).join('');
  $('projectCategory').value = data.categories.some(item => String(item.id) === selected) ? selected : '';
  $('categoryList').innerHTML = data.categories.map(item => `<span class="category-chip">${esc(item.name)}${item.fixed ? '' : `<button type="button" aria-label="Delete ${esc(item.name)}" data-category="${item.id}">×</button>`}</span>`).join('');
  if (!$('settingsForm').contains(document.activeElement)) {
    $('settingWhatsapp').value = data.settings.whatsapp || '';
    $('settingEmail').value = data.settings.email || '';
  }
  $('projectList').innerHTML = data.projects.map(project => {
    const picture = project.poster_id || (isVideo(project.mime) ? '' : project.media_id);
    return `<article class="admin-project-row" data-id="${esc(project.id)}">
      ${picture ? `<img class="admin-project-thumb" src="media/${esc(picture)}" alt="" loading="lazy">` : '<span class="admin-project-thumb"></span>'}
      <div class="admin-project-info"><strong>${esc(project.title)}</strong><span>${esc(project.category || 'No category')}${project.client ? `, ${esc(project.client)}` : ''}</span><div class="status-pills"><span class="${project.published ? '' : 'unpublished'}">${project.published ? 'Published' : 'Draft'}</span>${project.featured ? '<span>Featured</span>' : ''}${isVideo(project.mime) ? '<span>Video</span>' : ''}</div></div>
      <div class="row-actions"><button type="button" data-do="preview">Preview</button><button type="button" data-do="edit">Edit</button><button type="button" data-do="published">${project.published ? 'Unpublish' : 'Publish'}</button><button type="button" data-do="featured">${project.featured ? 'Unfeature' : 'Feature'}</button><button type="button" class="delete" data-do="delete">Delete</button></div>
    </article>`;
  }).join('') || '<p class="muted">No projects yet. Add your first one above.</p>';
  $('enquiryList').innerHTML = data.enquiries.map(item => `
    <article class="enquiry"><strong>${esc(item.name)}</strong>, ${esc(item.contact)}<br><span class="muted">${esc(item.service)}, ${new Date(item.created_at).toLocaleString()}</span><p>${esc(item.message)}</p><div class="row-actions"><button type="button" class="delete" data-enquiry="${esc(item.id)}">Delete</button></div></article>`).join('') || '<p class="muted">Messages from your website will appear here.</p>';
}

/* Files */
function toBlob(source, width, height, type) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(resolve, type, 0.85));
}
async function optimiseImage(file) {
  if (file.type === 'image/gif') return file; // keeps animation
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('This image could not be opened. Please choose another file.'); }
  let blob = await toBlob(bitmap, bitmap.width, bitmap.height, 'image/webp');
  if (blob?.type !== 'image/webp' && file.type === 'image/jpeg') blob = await toBlob(bitmap, bitmap.width, bitmap.height, 'image/jpeg');
  return blob && blob.size < file.size ? blob : file;
}
// Takes a cover picture from the video, and doubles as a check that browsers can play it.
function videoCover(file) {
  return new Promise(resolve => {
    const video = document.createElement('video'), url = URL.createObjectURL(file);
    const finish = blob => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(blob); };
    const timer = setTimeout(() => finish(null), 15000);
    video.muted = true; video.playsInline = true; video.preload = 'auto';
    video.onerror = () => finish(null);
    video.onloadeddata = () => { video.currentTime = Number.isFinite(video.duration) ? Math.min(1, video.duration / 3) : 0.1; };
    video.onseeked = async () => finish(video.videoWidth ? await toBlob(video, video.videoWidth, video.videoHeight, 'image/jpeg') : null);
    video.src = url; video.load();
  });
}
async function upload(blob, onProgress) {
  const { id, chunkSize } = await api('POST', 'media', { type: blob.type, size: blob.size });
  try {
    for (let n = 0; n * chunkSize < blob.size; n++) {
      const part = blob.slice(n * chunkSize, (n + 1) * chunkSize);
      for (let attempt = 1; ; attempt++) {
        try { await api('PUT', `media/${id}/${n}`, part); break; }
        catch (error) {
          if (attempt === 3 || (error.status && error.status < 500)) throw error;
          await new Promise(resolve => setTimeout(resolve, attempt * 1500));
        }
      }
      onProgress(Math.min(1, (n + 1) * chunkSize / blob.size));
    }
    return id;
  } catch (error) { api('DELETE', `media/${id}`).catch(() => {}); throw error; }
}
const mediaTag = (url, video) => video ? `<video src="${esc(url)}" controls playsinline preload="metadata"></video>` : `<img src="${esc(url)}" alt="">`;
function showFile(url, video) { $('filePreview').innerHTML = url ? mediaTag(url, video) : ''; $('filePreview').hidden = !url; }
$('projectFile').addEventListener('change', () => {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = '';
  const file = $('projectFile').files[0];
  message('projectMessage', '');
  if (!file) return showFile(editing ? `media/${editing.media_id}` : '', editing && isVideo(editing.mime));
  if (![...IMAGES, ...VIDEOS].includes(file.type)) { $('projectFile').value = ''; showFile(''); return message('projectMessage', 'Use a JPG, PNG, WebP, GIF, MP4, WebM or MOV file.', true); }
  if (isVideo(file.type) && file.size > MAX_FILE) { $('projectFile').value = ''; showFile(''); return message('projectMessage', `This video is ${Math.ceil(file.size / MB)} MB. The limit is 50 MB, so please export a smaller MP4.`, true); }
  previewUrl = URL.createObjectURL(file);
  showFile(previewUrl, isVideo(file.type));
  if (file.type === 'video/quicktime') message('projectMessage', 'MOV videos may not play on every phone. Export as MP4 (H.264) if you can.');
});

/* Project form */
const formValues = () => ({ title: $('projectTitle').value.trim(), description: $('projectDescription').value.trim(), details: $('projectDetails').value.trim(), client: $('projectClient').value.trim(), category_id: Number($('projectCategory').value) || null, featured: $('projectFeatured').checked });
function resetForm() {
  editing = null;
  $('projectForm').reset();
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = ''; showFile('');
  $('editorTitle').textContent = 'Add a project';
  $('fileHelp').textContent = FILE_HELP;
  $('uploadProgress').hidden = true;
  message('projectMessage', '');
}
function edit(project) {
  resetForm();
  editing = project;
  $('projectTitle').value = project.title; $('projectDescription').value = project.description;
  $('projectDetails').value = project.details; $('projectClient').value = project.client;
  $('projectCategory').value = project.category_id || ''; $('projectFeatured').checked = Boolean(project.featured);
  $('editorTitle').textContent = 'Edit project';
  $('fileHelp').textContent = 'The current file stays unless you choose a new one.';
  showFile(`media/${project.media_id}`, isVideo(project.mime));
  $('editor').scrollIntoView();
}
$('projectForm').addEventListener('submit', event => {
  event.preventDefault();
  const published = event.submitter?.value !== 'draft', file = $('projectFile').files[0], target = editing;
  if (!file && !target) return message('projectMessage', 'Choose an image or video first.', true);
  busy(event.submitter || $('previewButton'), async () => {
    const uploaded = [];
    let saved = false;
    try {
      const values = { ...formValues(), published };
      if (file) {
        message('projectMessage', 'Preparing file…');
        const video = isVideo(file.type);
        const main = video ? file : await optimiseImage(file);
        if (main.size > MAX_FILE) throw new Error('This image is larger than 50 MB. Please choose a smaller one.');
        const cover = video ? await videoCover(file) : null;
        if (video && !cover && !confirm('This browser cannot play this video, so some visitors may not be able to either. Upload it anyway?')) throw new Error('Upload cancelled. Export the video as MP4 (H.264) and try again.');
        $('uploadProgress').hidden = false; $('uploadProgress').value = 0;
        message('projectMessage', 'Uploading. Keep this page open.');
        if (cover) { values.poster_id = await upload(cover, () => {}); uploaded.push(values.poster_id); }
        values.media_id = await upload(main, progress => { $('uploadProgress').value = progress; });
        uploaded.push(values.media_id);
      }
      await api(target ? 'PUT' : 'POST', target ? `projects/${target.id}` : 'projects', values);
      saved = true;
      resetForm();
      toast(published ? 'Published. It is on your website now.' : 'Saved as a draft. Visitors cannot see it.');
      await refresh();
    } catch (error) {
      $('uploadProgress').hidden = true;
      if (saved) return toast('Saved, but the list did not refresh. Reload this page.');
      uploaded.forEach(id => api('DELETE', `media/${id}`).catch(() => {}));
      message('projectMessage', error.message, true);
    }
  });
});
$('resetButton').addEventListener('click', resetForm);
function preview(project, url, video) {
  $('previewContent').innerHTML = `${url ? mediaTag(url, video) : '<p>Choose a file to see it here.</p>'}<h2>${esc(project.title || 'Untitled')}</h2><p class="muted">${esc(project.category || 'No category')}${project.client ? ` for ${esc(project.client)}` : ''}</p><p>${esc(project.description)}</p>${project.details ? `<h3>Project details</h3><p>${esc(project.details)}</p>` : ''}`;
  $('previewDialog').showModal();
}
$('previewButton').addEventListener('click', () => {
  const values = formValues(), file = $('projectFile').files[0];
  preview({ ...values, category: data.categories.find(item => item.id === values.category_id)?.name }, previewUrl || (editing ? `media/${editing.media_id}` : ''), isVideo(file?.type || editing?.mime || ''));
});
$('previewClose').addEventListener('click', () => $('previewDialog').close());
$('previewDialog').addEventListener('close', () => { $('previewContent').innerHTML = ''; });

const act = (button, work, done) => busy(button, async () => {
  try { await work(); await refresh(); toast(done); } catch (error) { toast(error.message); }
});
$('projectList').addEventListener('click', event => {
  const button = event.target.closest('[data-do]');
  const project = button && data.projects.find(item => item.id === button.closest('[data-id]').dataset.id);
  if (!project) return;
  const action = button.dataset.do;
  if (action === 'preview') return preview(project, `media/${project.media_id}`, isVideo(project.mime));
  if (action === 'edit') return edit(project);
  if (action === 'delete') {
    if (confirm(`Permanently delete "${project.title}" and its file?`)) act(button, async () => { await api('DELETE', `projects/${project.id}`); if (editing?.id === project.id) resetForm(); }, 'Project deleted.');
    return;
  }
  act(button, () => api('PATCH', `projects/${project.id}`, { [action]: !project[action] }), action === 'published' ? (project.published ? 'Hidden from your website.' : 'Published. It is on your website now.') : 'Updated.');
});
$('enquiryList').addEventListener('click', event => {
  const button = event.target.closest('[data-enquiry]');
  if (button && confirm('Delete this enquiry?')) act(button, () => api('DELETE', `enquiries/${button.dataset.enquiry}`), 'Enquiry deleted.');
});
$('categoryForm').addEventListener('submit', event => {
  event.preventDefault();
  act(event.submitter, async () => { await api('POST', 'categories', { name: $('newCategory').value }); $('newCategory').value = ''; }, 'Category added.');
});
$('categoryList').addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (button && confirm('Delete this category? Its projects stay, without a category.')) act(button, () => api('DELETE', `categories/${button.dataset.category}`), 'Category deleted.');
});
$('settingsForm').addEventListener('submit', event => {
  event.preventDefault();
  act(event.submitter, () => api('PUT', 'settings', { whatsapp: $('settingWhatsapp').value, email: $('settingEmail').value }), 'Contact details saved.');
});

/* Backup: a plain ZIP built in the browser */
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
function crc32(bytes) { let c = ~0; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8); return ~c >>> 0; }
function makeZip() {
  const parts = [], central = [];
  let offset = 0;
  const record = (signature, fields) => {
    const view = new DataView(new ArrayBuffer(4 + fields.reduce((sum, [size]) => sum + size, 0)));
    view.setUint32(0, signature, true);
    let at = 4;
    for (const [size, value] of fields) { size === 2 ? view.setUint16(at, value, true) : view.setUint32(at, value, true); at += size; }
    return view.buffer;
  };
  return {
    add(name, bytes) {
      const label = new TextEncoder().encode(name);
      const shared = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc32(bytes)], [4, bytes.length], [4, bytes.length], [2, label.length], [2, 0]];
      parts.push(record(0x04034b50, shared), label, new Blob([bytes]));
      central.push(record(0x02014b50, [[2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), label);
      offset += 30 + label.length + bytes.length;
    },
    finish() {
      const size = central.reduce((sum, item) => sum + item.byteLength, 0), count = central.length / 2;
      return new Blob([...parts, ...central, record(0x06054b50, [[2, 0], [2, 0], [2, count], [2, count], [4, size], [4, offset], [2, 0]])], { type: 'application/zip' });
    }
  };
}
$('backupButton').addEventListener('click', event => busy(event.target, async () => {
  const label = event.target.textContent;
  try {
    await refresh();
    const zip = makeZip(), extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
    const projects = [];
    for (const [index, project] of data.projects.entries()) {
      event.target.textContent = `Saving ${index + 1} of ${data.projects.length}`;
      const response = await fetch(`media/${project.media_id}`);
      if (!response.ok) throw new Error(`Backup stopped: the file for "${project.title}" could not be downloaded.`);
      const file = `media/${String(index + 1).padStart(3, '0')}-${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.${extensions[project.mime]}`;
      zip.add(file, new Uint8Array(await response.arrayBuffer()));
      projects.push({ ...project, file });
    }
    zip.add('content.json', new TextEncoder().encode(JSON.stringify({ exported: new Date().toISOString(), projects, categories: data.categories, settings: data.settings, enquiries: data.enquiries }, null, 2)));
    const link = document.createElement('a'), url = URL.createObjectURL(zip.finish());
    link.href = url; link.download = `nnc-backup-${new Date().toISOString().slice(0, 10)}.zip`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('Backup downloaded.');
  } catch (error) { toast(error.message); } finally { event.target.textContent = label; }
}));

resetForm();
fetch('api/auth').then(async response => {
  if (!response.ok) throw new Error();
  auth = await response.json();
  if (auth.signedIn) return openDashboard();
  $('showLogin').hidden = !auth.ready;
  show(auth.ready ? 'loginPanel' : 'setupPanel');
}).catch(() => { $('starting').textContent = 'The admin panel is not available at this address. If this is your Cloudflare website, check your internet and reload.'; });
