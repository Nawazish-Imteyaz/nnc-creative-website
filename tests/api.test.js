// Runs the real Worker with Cloudflare's local D1 and KV. Usage: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const port = 8799, base = `http://127.0.0.1:${port}`, code = 'test-setup-code-123456';
const wrangler = process.env.WRANGLER || path.resolve('node_modules/wrangler/bin/wrangler.js');
const state = mkdtempSync(path.join(tmpdir(), 'nnc-test-'));
let server, cookie = '';
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
delete env.CLOUDFLARE_API_TOKEN; // tests never touch a real account

async function api(method, url, data, options = {}) {
  const raw = data instanceof Uint8Array;
  const response = await fetch(base + url, {
    method, body: data === undefined ? undefined : raw ? data : JSON.stringify(data),
    headers: { origin: options.origin || base, ...(options.anon ? {} : { cookie }), ...options.headers }
  });
  const set = response.headers.get('set-cookie');
  if (set && !options.anon) cookie = set.split(';')[0];
  return { status: response.status, headers: response.headers, data: await response.json().catch(() => null) };
}
async function upload(bytes, type) {
  const { data } = await api('POST', '/api/media', { type, size: bytes.length });
  for (let n = 0; n * data.chunkSize < bytes.length; n++) {
    const result = await api('PUT', `/api/media/${data.id}/${n}`, bytes.subarray(n * data.chunkSize, (n + 1) * data.chunkSize));
    assert.equal(result.status, 200, JSON.stringify(result.data));
  }
  return data.id;
}
const file = (size, head) => { const b = new Uint8Array(size).map((_, i) => (i * 7 + (i >> 12)) & 255); b.set(head); return b; };
const JPG = [0xff, 0xd8, 0xff, 0xe0], MP4 = [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70];
const publicProjects = async () => (await api('GET', '/api/site', undefined, { anon: true })).data.projects;

before(async () => {
  execFileSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { env, stdio: 'pipe' });
  server = spawn(process.execPath, [wrangler, 'dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', state, '--var', `SETUP_CODE:${code}`], { env, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${base}/api/site`)).ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error('The local server did not start');
});
after(async () => {
  if (process.platform === 'win32') { try { execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {} } else server.kill();
  await new Promise(resolve => setTimeout(resolve, 500));
  try { rmSync(state, { recursive: true, force: true, maxRetries: 5 }); } catch {}
});

test('setup, login and access control', async () => {
  const salt = 'a'.repeat(32), key = 'b'.repeat(64);
  assert.equal((await api('GET', '/api/admin')).status, 401);
  assert.equal((await api('POST', '/api/projects', { title: 'x' })).status, 401);
  assert.equal((await api('POST', '/api/setup', { code: 'wrong', email: 'a@b.co', salt, key })).status, 403);
  assert.equal((await api('POST', '/api/setup', { code, email: 'Owner@Example.com', salt, key })).status, 200);
  assert.equal((await api('GET', '/api/admin')).status, 200);
  assert.equal((await api('POST', '/api/logout', {}, { origin: 'https://evil.example' })).status, 403);
  const old = cookie;
  assert.equal((await api('POST', '/api/logout', {})).status, 200);
  cookie = old;
  assert.equal((await api('GET', '/api/admin')).status, 401, 'signed-out session must not work');
  assert.equal((await api('POST', '/api/login', { email: 'owner@example.com', key: 'c'.repeat(64) })).status, 401);
  assert.equal((await api('POST', '/api/login', { email: 'owner@example.com', key })).status, 200);
});

test('image: draft stays private, publish, edit, unpublish, delete', async () => {
  const bytes = file(50000, JPG), media = await upload(bytes, 'image/jpeg');
  const fields = { title: 'Poster', description: 'About', details: 'More', client: 'Client', category_id: 1 };
  const { data: { id } } = await api('POST', '/api/projects', { ...fields, media_id: media });
  assert.equal((await publicProjects()).length, 0);
  assert.equal((await fetch(`${base}/media/${media}`)).status, 404, 'draft file must be private');
  assert.equal((await fetch(`${base}/media/${media}`, { headers: { cookie } })).status, 200, 'admin can preview');
  await api('PATCH', `/api/projects/${id}`, { published: true });
  const [shown] = await publicProjects();
  assert.equal(shown.category_slug, 'graphic-design');
  assert.deepEqual(new Uint8Array(await (await fetch(`${base}/media/${media}`)).arrayBuffer()), bytes);
  await api('PUT', `/api/projects/${id}`, { ...fields, title: 'New title', published: true, featured: true });
  const [edited] = await publicProjects();
  assert.deepEqual([edited.title, edited.description, edited.media_id, edited.featured], ['New title', 'About', media, 1]);
  const replacement = await upload(file(3000, JPG), 'image/jpeg');
  await api('PUT', `/api/projects/${id}`, { ...fields, media_id: replacement, published: true });
  assert.equal((await fetch(`${base}/media/${media}`, { headers: { cookie } })).status, 404, 'replaced file is removed');
  await api('PATCH', `/api/projects/${id}`, { published: false });
  assert.equal((await publicProjects()).length, 0);
  assert.equal((await fetch(`${base}/media/${replacement}`)).status, 404);
  assert.equal((await api('DELETE', `/api/projects/${id}`)).status, 200);
  assert.equal((await api('GET', '/api/admin')).data.storage.used, 0, 'storage is released');
});

test('10 MB video uploads in pieces and can be streamed', async () => {
  const bytes = file(10 * 1024 * 1024 + 123, MP4), media = await upload(bytes, 'video/mp4');
  const { data: { id } } = await api('POST', '/api/projects', { title: 'Reel', category_id: 2, media_id: media, published: true });
  assert.deepEqual(new Uint8Array(await (await fetch(`${base}/media/${media}`)).arrayBuffer()), bytes);
  const range = async value => { const r = await fetch(`${base}/media/${media}`, { headers: { range: value } }); return [r.status, r.headers.get('content-range'), new Uint8Array(await r.arrayBuffer())]; };
  let [status, where, part] = await range('bytes=0-1');
  assert.deepEqual([status, where, part.length], [206, `bytes 0-1/${bytes.length}`, 2]);
  const joined = []; let at = 0;
  while (at < bytes.length) { [status, where, part] = await range(`bytes=${at}-`); assert.equal(status, 206); joined.push(Buffer.from(part)); at += part.length; }
  assert.equal(Buffer.compare(Buffer.concat(joined), Buffer.from(bytes)), 0);
  assert.deepEqual((await range('bytes=-5'))[2], bytes.slice(-5));
  assert.equal((await range(`bytes=${bytes.length}-`))[0], 416);
  await api('DELETE', `/api/projects/${id}`);
});

test('bad input is refused', async () => {
  assert.equal((await api('POST', '/api/media', { type: 'image/svg+xml', size: 100 })).status, 400);
  assert.equal((await api('POST', '/api/media', { type: 'video/mp4', size: 51 * 1024 * 1024 })).status, 413);
  const { data } = await api('POST', '/api/media', { type: 'image/jpeg', size: 100 });
  assert.equal((await api('PUT', `/api/media/${data.id}/0`, new Uint8Array(100))).status, 400, 'fake image');
  assert.equal((await api('POST', '/api/projects', { title: 'x', media_id: data.id })).status, 400, 'unfinished upload');
  assert.equal((await api('DELETE', '/api/categories/1')).status, 400);
  assert.equal((await api('POST', '/api/categories', { name: 'graphic design' })).status, 409);
  assert.equal((await api('PUT', '/api/settings', { whatsapp: '12' })).status, 400);
});

test('settings and enquiries', async () => {
  assert.equal((await api('PUT', '/api/settings', { whatsapp: '+91 98765 43210', email: 'a@b.co' })).status, 200);
  assert.equal((await api('GET', '/api/site', undefined, { anon: true })).data.settings.whatsapp, '919876543210');
  const enquiry = { name: 'N', contact: 'n@x.co', service: 'SEO', message: 'Hello' };
  for (let i = 0; i < 5; i++) assert.equal((await api('POST', '/api/enquiries', enquiry, { anon: true })).status, 201);
  assert.equal((await api('POST', '/api/enquiries', enquiry, { anon: true })).status, 429);
  assert.equal((await api('GET', '/api/admin')).data.enquiries.length, 5);
});

test('password guessing is locked out', async () => {
  let last;
  for (let i = 0; i < 9; i++) last = await api('POST', '/api/login', { email: 'owner@example.com', key: 'd'.repeat(64) }, { anon: true });
  assert.equal(last.status, 429);
});
