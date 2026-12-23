// API, admin sign-in and media delivery. Static pages in public/ are served by Cloudflare directly.
const CHUNK = 4 * 1024 * 1024;
const MAX_FILE = 50 * 1024 * 1024;
const MAX_TOTAL = 950 * 1024 * 1024; // KV free storage is 1 GB
const SESSION_MS = 14 * 86400e3;
const FIXED_SLUGS = ['graphic-design', 'video-editing']; // these have their own pages

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers }
});
const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const chunkKey = (id, n) => `media/${id}/${n}`;

function text(value, label, max, required = false) {
  const clean = String(value ?? '').trim();
  if (required && !clean) fail(400, `${label} is required.`);
  if (clean.length > max) fail(400, `${label} is too long (maximum ${max} characters).`);
  return clean;
}
async function body(request) {
  if (Number(request.headers.get('content-length')) > 40000) fail(413, 'Too much data.');
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Invalid request.');
  return data;
}

/* Sign-in */
const cookieName = request => new URL(request.url).protocol === 'https:' ? '__Host-nnc' : 'nnc';
function sessionCookie(request, token, seconds) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure}`;
}
function readToken(request) {
  const prefix = `${cookieName(request)}=`;
  const part = (request.headers.get('cookie') || '').split(/;\s*/).find(item => item.startsWith(prefix));
  return part ? part.slice(prefix.length) : '';
}
async function isAdmin(request, env) {
  const token = readToken(request);
  if (!token) return false;
  return Boolean(await env.DB.prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?').bind(await sha256(token), Date.now()).first());
}
async function startSession(request, env) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now()),
    env.DB.prepare('INSERT INTO sessions VALUES (?, ?)').bind(await sha256(token), Date.now() + SESSION_MS)
  ]);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, token, SESSION_MS / 1000) });
}
// Recording before checking stops parallel guesses from slipping past the limit.
async function limit(request, env, kind, max, windowMs) {
  const ip = await sha256(request.headers.get('cf-connecting-ip') || 'local');
  const now = Date.now();
  const results = await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE at < ?').bind(now - 86400e3),
    env.DB.prepare('INSERT INTO attempts VALUES (?, ?, ?)').bind(kind, ip, now),
    env.DB.prepare('SELECT COUNT(*) AS n FROM attempts WHERE kind = ? AND ip_hash = ? AND at > ?').bind(kind, ip, now - windowMs)
  ]);
  if (results[2].results[0].n > max) fail(429, 'Too many attempts. Please wait a while and try again.');
  return () => env.DB.prepare('DELETE FROM attempts WHERE kind = ? AND ip_hash = ?').bind(kind, ip).run();
}
async function setup(request, env) {
  const clear = await limit(request, env, 'setup', 5, 15 * 60e3);
  const data = await body(request);
  if (!env.SETUP_CODE || env.SETUP_CODE.length < 16) fail(503, 'Setup is off. Add a SETUP_CODE secret of at least 16 characters in Cloudflare.');
  if (await sha256(String(data.code || '')) !== await sha256(env.SETUP_CODE)) fail(403, 'The setup code is not correct.');
  const email = text(data.email, 'Email', 200, true).toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(data.salt) || !/^[0-9a-f]{64}$/.test(data.key)) fail(400, 'Invalid request.');
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO admin VALUES (1, ?, ?, ?)').bind(email, data.salt, await sha256(data.key)),
    env.DB.prepare('DELETE FROM sessions')
  ]);
  await clear();
  return startSession(request, env);
}
async function login(request, env) {
  const clear = await limit(request, env, 'login', 8, 15 * 60e3);
  const data = await body(request);
  const admin = await env.DB.prepare('SELECT email, key_hash FROM admin WHERE id = 1').first();
  const keyHash = await sha256(String(data.key || ''));
  if (!admin || keyHash !== admin.key_hash || String(data.email || '').trim().toLowerCase() !== admin.email) fail(401, 'Email or password is not correct.');
  await clear();
  return startSession(request, env);
}

/* Media */
const TYPES = {
  'image/jpeg': b => b[0] === 0xff && b[1] === 0xd8,
  'image/png': b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e,
  'image/webp': b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  'image/gif': b => ascii(b, 0, 3) === 'GIF',
  'video/mp4': b => ascii(b, 4, 8) === 'ftyp',
  'video/quicktime': b => ['ftyp', 'moov', 'wide', 'mdat', 'free'].includes(ascii(b, 4, 8)),
  'video/webm': b => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3
};
const ascii = (bytes, from, to) => String.fromCharCode(...bytes.slice(from, to));

async function deleteMedia(env, id) {
  const media = id && await env.DB.prepare('SELECT chunks FROM media WHERE id = ?').bind(id).first();
  if (!media) return;
  await Promise.all(Array.from({ length: media.chunks }, (_, n) => env.MEDIA.delete(chunkKey(id, n))));
  await env.DB.prepare('DELETE FROM media WHERE id = ?').bind(id).run();
}
const UNUSED = 'NOT EXISTS (SELECT 1 FROM projects WHERE media_id = media.id OR poster_id = media.id)';

async function createMedia(request, env) {
  const data = await body(request);
  const size = Number(data.size);
  if (!Object.hasOwn(TYPES, data.type)) fail(400, 'Use a JPG, PNG, WebP, GIF, MP4, WebM or MOV file.');
  if (!Number.isInteger(size) || size < 16) fail(400, 'This file is empty.');
  if (size > MAX_FILE) fail(413, 'This file is larger than 50 MB. Please compress it and try again.');
  const stale = await env.DB.prepare(`SELECT id FROM media WHERE created_at < ? AND ${UNUSED} LIMIT 3`).bind(Date.now() - 86400e3).all();
  for (const row of stale.results) await deleteMedia(env, row.id);
  const { used } = await env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS used FROM media').first();
  if (used + size > MAX_TOTAL) fail(507, 'Free storage is full. Delete some old projects first.');
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO media (id, mime, size, chunks, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, data.type, size, Math.ceil(size / CHUNK), Date.now()).run();
  return json({ id, chunkSize: CHUNK }, 201);
}
async function putChunk(request, env, id, n) {
  const media = await env.DB.prepare('SELECT * FROM media WHERE id = ?').bind(id).first();
  if (!media) fail(404, 'Upload not found.');
  if (n >= media.chunks || n > media.received || media.received === media.chunks) fail(409, 'Upload is out of order. Please try again.');
  const expected = Math.min(CHUNK, media.size - n * CHUNK);
  if (Number(request.headers.get('content-length')) !== expected) fail(400, 'Upload was incomplete. Please try again.');
  const data = await request.arrayBuffer();
  if (data.byteLength !== expected) fail(400, 'Upload was incomplete. Please try again.');
  if (n === 0 && !TYPES[media.mime](new Uint8Array(data, 0, 16))) fail(400, 'This file does not match its type. Please export it again.');
  await env.MEDIA.put(chunkKey(id, n), data);
  await env.DB.prepare('UPDATE media SET received = MAX(received, ?) WHERE id = ?').bind(n + 1, id).run();
  return json({ ok: true });
}
async function removeUnusedMedia(env, id) {
  const free = await env.DB.prepare(`SELECT 1 FROM media WHERE id = ? AND ${UNUSED}`).bind(id).first();
  if (free) await deleteMedia(env, id);
  return json({ ok: true });
}
async function serveMedia(request, env, id) {
  const media = await env.DB.prepare(`SELECT media.*, EXISTS (SELECT 1 FROM projects WHERE published = 1 AND (media_id = media.id OR poster_id = media.id)) AS is_public FROM media WHERE id = ? AND received = chunks`).bind(id).first();
  if (!media || (!media.is_public && !await isAdmin(request, env))) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const headers = {
    'content-type': media.mime, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', etag: `"${id}"`,
    'content-security-policy': "default-src 'none'; sandbox",
    'cache-control': media.is_public ? 'public, max-age=86400' : 'private, no-store'
  };
  const wanted = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (wanted && (wanted[1] || wanted[2])) {
    const start = wanted[1] ? Number(wanted[1]) : Math.max(0, media.size - Number(wanted[2]));
    const asked = wanted[1] && wanted[2] ? Number(wanted[2]) : media.size - 1;
    if (start >= media.size || asked < start) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${media.size}` } });
    // One stored piece per reply: players simply ask for the next range.
    const n = Math.floor(start / CHUNK);
    const end = Math.min(asked, media.size - 1, (n + 1) * CHUNK - 1);
    Object.assign(headers, { 'content-range': `bytes ${start}-${end}/${media.size}`, 'content-length': String(end - start + 1) });
    if (request.method === 'HEAD') return new Response(null, { status: 206, headers });
    const data = await env.MEDIA.get(chunkKey(id, n), 'arrayBuffer');
    if (!data) return new Response('Not available yet', { status: 503, headers: { 'retry-after': '10', 'cache-control': 'no-store' } });
    return new Response(data.slice(start - n * CHUNK, end - n * CHUNK + 1), { status: 206, headers });
  }
  if (request.headers.get('if-none-match') === headers.etag) return new Response(null, { status: 304, headers });
  if (request.method === 'HEAD') return new Response(null, { headers: { ...headers, 'content-length': String(media.size) } });
  const first = await env.MEDIA.get(chunkKey(id, 0), 'stream');
  if (!first) return new Response('Not available yet', { status: 503, headers: { 'retry-after': '10', 'cache-control': 'no-store' } });
  const { readable, writable } = new FixedLengthStream(media.size);
  (async () => {
    await first.pipeTo(writable, { preventClose: true });
    for (let n = 1; n < media.chunks; n++) {
      const part = await env.MEDIA.get(chunkKey(id, n), 'stream');
      if (!part) throw new Error('Missing media piece');
      await part.pipeTo(writable, { preventClose: true });
    }
    await writable.close();
  })().catch(error => writable.abort(error).catch(() => {}));
  return new Response(readable, { headers });
}

/* Content */
const PROJECT_SQL = `SELECT p.id, p.title, p.description, p.details, p.client, p.category_id, p.media_id, p.poster_id, p.featured, p.published, p.created_at,
  c.name AS category, c.slug AS category_slug, m.mime, m.size FROM projects p JOIN media m ON m.id = p.media_id LEFT JOIN categories c ON c.id = p.category_id`;
const ORDER = ' ORDER BY p.featured DESC, p.created_at DESC';
const settingsObject = rows => Object.fromEntries(rows.map(row => [row.key, row.value]));

async function site(env) {
  const [projects, categories, settings] = await env.DB.batch([
    env.DB.prepare(`${PROJECT_SQL} WHERE p.published = 1${ORDER}`),
    env.DB.prepare('SELECT name, slug FROM categories ORDER BY id'),
    env.DB.prepare('SELECT key, value FROM settings')
  ]);
  return json({ projects: projects.results, categories: categories.results, settings: settingsObject(settings.results) });
}
async function dashboard(env) {
  const [projects, categories, settings, enquiries, used] = await env.DB.batch([
    env.DB.prepare(PROJECT_SQL + ' ORDER BY p.created_at DESC'),
    env.DB.prepare('SELECT id, name, slug FROM categories ORDER BY id'),
    env.DB.prepare('SELECT key, value FROM settings'),
    env.DB.prepare('SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 200'),
    env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS used FROM media')
  ]);
  return json({
    projects: projects.results, settings: settingsObject(settings.results), enquiries: enquiries.results,
    categories: categories.results.map(item => ({ ...item, fixed: FIXED_SLUGS.includes(item.slug) })),
    storage: { used: used.results[0].used, total: MAX_TOTAL }
  });
}
async function saveProject(request, env, id) {
  const data = await body(request);
  const old = id && await env.DB.prepare('SELECT media_id, poster_id FROM projects WHERE id = ?').bind(id).first();
  if (id && !old) fail(404, 'Project not found.');
  const title = text(data.title, 'Title', 120, true);
  const values = [title, text(data.description, 'Description', 1200), text(data.details, 'Details', 4000), text(data.client, 'Client', 120)];
  const category = data.category_id ? Number(data.category_id) : null;
  if (category && !await env.DB.prepare('SELECT 1 FROM categories WHERE id = ?').bind(category).first()) fail(400, 'Choose a category from the list.');
  const mediaId = data.media_id || old?.media_id;
  const posterId = data.media_id ? data.poster_id || null : old?.poster_id || null;
  if (!mediaId) fail(400, 'Choose an image or video.');
  for (const item of [mediaId, posterId].filter(Boolean)) {
    if (!await env.DB.prepare('SELECT 1 FROM media WHERE id = ? AND received = chunks').bind(item).first()) fail(400, 'The upload did not finish. Please choose the file again.');
  }
  const now = Date.now();
  const flags = [data.featured ? 1 : 0, data.published ? 1 : 0];
  if (id) {
    await env.DB.prepare('UPDATE projects SET title=?, description=?, details=?, client=?, category_id=?, media_id=?, poster_id=?, featured=?, published=?, updated_at=? WHERE id=?').bind(...values, category, mediaId, posterId, ...flags, now, id).run();
    if (old.media_id !== mediaId) { await removeUnusedMedia(env, old.media_id); if (old.poster_id) await removeUnusedMedia(env, old.poster_id); }
    return json({ id });
  }
  const newId = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO projects (id, title, description, details, client, category_id, media_id, poster_id, featured, published, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(newId, ...values, category, mediaId, posterId, ...flags, now, now).run();
  return json({ id: newId }, 201);
}
async function patchProject(request, env, id) {
  const data = await body(request);
  const field = ['published', 'featured'].find(name => typeof data[name] === 'boolean');
  if (!field) fail(400, 'Nothing to change.');
  const result = await env.DB.prepare(`UPDATE projects SET ${field} = ?, updated_at = ? WHERE id = ?`).bind(data[field] ? 1 : 0, Date.now(), id).run();
  if (!result.meta.changes) fail(404, 'Project not found.');
  return json({ ok: true });
}
async function deleteProject(env, id) {
  const old = await env.DB.prepare('SELECT media_id, poster_id FROM projects WHERE id = ?').bind(id).first();
  if (!old) fail(404, 'Project not found.');
  await env.DB.prepare('DELETE FROM projects WHERE id = ?').bind(id).run();
  await removeUnusedMedia(env, old.media_id);
  if (old.poster_id) await removeUnusedMedia(env, old.poster_id);
  return json({ ok: true });
}
async function addCategory(request, env) {
  const name = text((await body(request)).name, 'Name', 50, true);
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || crypto.randomUUID().slice(0, 8);
  if (await env.DB.prepare('SELECT 1 FROM categories WHERE name = ? OR slug = ?').bind(name, slug).first()) fail(409, 'That category already exists.');
  await env.DB.prepare('INSERT INTO categories (name, slug) VALUES (?, ?)').bind(name, slug).run();
  return json({ ok: true }, 201);
}
async function deleteCategory(env, id) {
  const category = await env.DB.prepare('SELECT slug FROM categories WHERE id = ?').bind(id).first();
  if (!category) fail(404, 'Category not found.');
  if (FIXED_SLUGS.includes(category.slug)) fail(400, 'This category has its own page and cannot be deleted.');
  await env.DB.batch([
    env.DB.prepare('UPDATE projects SET category_id = NULL WHERE category_id = ?').bind(id),
    env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id)
  ]);
  return json({ ok: true });
}
async function saveSettings(request, env) {
  const data = await body(request);
  const whatsapp = String(data.whatsapp || '').replace(/\D/g, '');
  const email = text(data.email, 'Email', 200);
  if (whatsapp && !/^[1-9]\d{9,14}$/.test(whatsapp)) fail(400, 'Enter the WhatsApp number with its country code, for example 919876543210.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  const statement = env.DB.prepare('INSERT OR REPLACE INTO settings VALUES (?, ?)');
  await env.DB.batch([statement.bind('whatsapp', whatsapp), statement.bind('email', email)]);
  return json({ ok: true });
}
async function addEnquiry(request, env) {
  const data = await body(request);
  if (data.website) return json({ ok: true }, 201); // hidden field: only bots fill it
  const values = [text(data.name, 'Name', 80, true), text(data.contact, 'Phone or email', 120, true), text(data.service, 'Service', 80, true), text(data.message, 'Message', 1000, true)];
  await limit(request, env, 'enquiry', 5, 3600e3);
  await env.DB.prepare('INSERT INTO enquiries VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), ...values, Date.now()).run();
  return json({ ok: true }, 201);
}

async function route(request, env) {
  const url = new URL(request.url);
  const method = request.method;
  const [, area, name, id, part] = url.pathname.split('/');
  if (area === 'media') {
    if (method !== 'GET' && method !== 'HEAD') fail(405, 'Not allowed.');
    return serveMedia(request, env, name || '');
  }
  if (method !== 'GET' && request.headers.get('origin') !== url.origin) fail(403, 'Request blocked.');
  switch (`${method} ${name}${id ? '/:id' : ''}`) {
    case 'GET site': return site(env);
    case 'POST enquiries': return addEnquiry(request, env);
    case 'GET auth': {
      const admin = await env.DB.prepare('SELECT salt FROM admin WHERE id = 1').first();
      return json({ ready: Boolean(admin), salt: admin?.salt || null, signedIn: await isAdmin(request, env) });
    }
    case 'POST setup': return setup(request, env);
    case 'POST login': return login(request, env);
  }
  if (!await isAdmin(request, env)) fail(401, 'Please sign in again.');
  switch (`${method} ${name}${id ? '/:id' : ''}`) {
    case 'POST logout':
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(readToken(request))).run();
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, '', 0) });
    case 'GET admin': return dashboard(env);
    case 'POST media': return createMedia(request, env);
    case 'PUT media/:id': return /^\d{1,2}$/.test(part || '') ? putChunk(request, env, id, Number(part)) : fail(404, 'Not found.');
    case 'DELETE media/:id': return removeUnusedMedia(env, id);
    case 'POST projects': return saveProject(request, env);
    case 'PUT projects/:id': return saveProject(request, env, id);
    case 'PATCH projects/:id': return patchProject(request, env, id);
    case 'DELETE projects/:id': return deleteProject(env, id);
    case 'POST categories': return addCategory(request, env);
    case 'DELETE categories/:id': return deleteCategory(env, Number(id));
    case 'PUT settings': return saveSettings(request, env);
    case 'DELETE enquiries/:id':
      await env.DB.prepare('DELETE FROM enquiries WHERE id = ?').bind(id).run();
      return json({ ok: true });
  }
  return fail(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  }
};
