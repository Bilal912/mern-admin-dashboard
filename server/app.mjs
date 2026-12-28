import express from 'express';
import { tokenService, verifyPassword, hashPassword } from './security.mjs';

const statuses = new Set(['planned', 'active', 'completed']);
function projectInput(body, partial) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (!keys.length || keys.some(k => !['name', 'status'].includes(k))) return null;
  const result = {};
  if (!partial || 'name' in body) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) return null;
    result.name = body.name.trim();
  }
  if ('status' in body) {
    if (!statuses.has(body.status)) return null;
    result.status = body.status;
  } else if (!partial) result.status = 'planned';
  return result;
}
export async function createApp({ repo, secret, staticDir }) {
  const tokens = tokenService(secret);
  const dummyHash = await hashPassword('dummy-password-for-timing-only');
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '16kb' }));
  const attempts = new Map();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  }, 60000);
  cleanup.unref();
  app.post('/api/login', async (req, res) => {
    const key = req.socket.remoteAddress ?? 'unknown';
    const now = Date.now();
    let entry = attempts.get(key);
    if (!entry || entry.until <= now) {
      if (attempts.size >= 10000) return res.status(429).json({ error: 'Too many requests' });
      entry = { count: 0, until: now + 60000 };
      attempts.set(key, entry);
    }
    if (++entry.count > 10) return res.status(429).set('Retry-After', '60').json({ error: 'Try again later' });
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 128) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const user = await repo.userByEmail(email.trim().toLowerCase());
    const valid = await verifyPassword(password, user?.passwordHash ?? dummyHash);
    if (!user || !valid) return res.status(401).json({ error: 'Invalid credentials' });
    attempts.delete(key);
    res.json({ token: await tokens.issue(String(user._id)), user: { email: user.email, role: user.role } });
  });
  app.use('/api', async (req, res, next) => {
    const header = req.get('authorization') ?? '';
    if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required' });
    let id;
    try { id = await tokens.verify(header.slice(7)); }
    catch { return res.status(401).json({ error: 'Invalid or expired session' }); }
    const user = await repo.userById(id);
    if (!user) return res.status(401).json({ error: 'Invalid session' });
    req.user = user;
    next();
  });
  const admin = (req, res, next) => req.user.role === 'admin'
    ? next() : res.status(403).json({ error: 'Admin access required' });
  app.get('/api/me', (req, res) => res.json({ email: req.user.email, role: req.user.role }));
  app.get('/api/projects', async (_req, res) => res.json(await repo.list()));
  app.post('/api/projects', admin, async (req, res) => {
    const input = projectInput(req.body, false);
    if (!input) return res.status(400).json({ error: 'Invalid project' });
    res.status(201).json(await repo.create(input.name, input.status, req.user.email));
  });
  app.patch('/api/projects/:id', admin, async (req, res) => {
    const input = projectInput(req.body, true);
    if (!input) return res.status(400).json({ error: 'Invalid project' });
    const project = await repo.update(req.params.id, input, req.user.email);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json(project);
  });
  app.get('/api/audit', admin, async (_req, res) => res.json(await repo.audit()));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  if (staticDir) app.use(express.static(staticDir));
  app.use((error, _req, res, _next) => {
    const status = error.type === 'entity.too.large' ? 413 : error instanceof SyntaxError ? 400 : 500;
    res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Invalid request body' });
  });
  return app;
}
