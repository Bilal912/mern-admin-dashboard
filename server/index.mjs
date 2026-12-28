import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';
import { repository } from './models.mjs';
const port = Number(process.env.PORT ?? 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const app = await createApp({
  repo: repository, secret: process.env.JWT_SECRET,
  staticDir: process.env.NODE_ENV === 'production' ? fileURLToPath(new URL('../dist', import.meta.url)) : undefined
});
await mongoose.connect(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/mern_dashboard', { serverSelectionTimeoutMS: 5000 });
const server = app.listen(port, '127.0.0.1', () => console.log('Dashboard API listening on port ' + port));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  const deadline = setTimeout(() => process.exit(1), 10000);
  deadline.unref();
  server.close(async () => { await mongoose.disconnect(); clearTimeout(deadline); process.exit(0); });
});
