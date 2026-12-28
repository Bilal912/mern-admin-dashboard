import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/app.mjs';
import { hashPassword, verifyPassword, tokenService } from '../server/security.mjs';

const secret = 'local-test-secret-at-least-32-characters';
const password = 'a-long-test-password';
test('password hashing and token validation', async () => {
  const hash = await hashPassword(password);
  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword('incorrect', hash), false);
  const service = tokenService(secret);
  const token = await service.issue('admin-id');
  assert.equal(await service.verify(token), 'admin-id');
  await assert.rejects(() => tokenService('different-secret-with-at-least-32-characters').verify(token));
});
test('authentication, role checks and project validation', async () => {
  const passwordHash = await hashPassword(password);
  const users = [
    { _id: 'admin-id', email: 'admin@example.com', role: 'admin', passwordHash },
    { _id: 'viewer-id', email: 'viewer@example.com', role: 'viewer', passwordHash }
  ];
  const projects = [];
  const events = [];
  const repo = {
    async userByEmail(email) { return users.find(u => u.email === email); },
    async userById(id) { return users.find(u => u._id === id); },
    async list() { return projects; },
    async create(name, status, actor) {
      const p = { _id: String(projects.length + 1), name, status };
      projects.push(p); events.push({ action: 'created', actor }); return p;
    },
    async update(id, patch, actor) {
      const p = projects.find(item => item._id === id);
      if (!p) return null;
      Object.assign(p, patch); events.push({ action: 'updated', actor }); return p;
    },
    async audit() { return events; }
  };
  const app = await createApp({ repo, secret });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const call = (path, method = 'GET', token, body) => fetch(base + path, {
    method, headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  try {
    assert.equal((await call('/projects')).status, 401);
    assert.equal((await call('/login', 'POST', null, { email: users[0].email, password: 'wrong' })).status, 401);
    const login = async email => (await (await call('/login', 'POST', null, { email, password })).json()).token;
    const admin = await login(users[0].email);
    const viewer = await login(users[1].email);
    assert.ok(admin && viewer);
    assert.equal((await call('/projects', 'POST', viewer, { name: 'Test' })).status, 403);
    assert.equal((await call('/audit', 'GET', viewer)).status, 403);
    assert.equal((await call('/projects', 'POST', admin, { name: '', role: 'admin' })).status, 400);
    const created = await call('/projects', 'POST', admin, { name: 'Demo', status: 'active' });
    assert.equal(created.status, 201);
    const project = await created.json();
    assert.equal((await call('/projects/' + project._id, 'PATCH', admin, { status: 'completed' })).status, 200);
    assert.equal((await call('/projects/' + project._id, 'PATCH', viewer, { status: 'planned' })).status, 403);
    assert.equal((await call('/projects', 'GET', viewer)).status, 200);
    assert.equal((await (await call('/audit', 'GET', admin)).json()).length, 2);
    users[0].role = 'viewer';
    assert.equal((await call('/audit', 'GET', admin)).status, 403);
  } finally { await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve())); }
});
