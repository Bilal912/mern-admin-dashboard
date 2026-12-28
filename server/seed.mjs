import mongoose from 'mongoose';
import { User } from './models.mjs';
import { hashPassword } from './security.mjs';
const email = process.env.SEED_EMAIL?.trim().toLowerCase();
const role = process.env.SEED_ROLE ?? 'admin';
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !['admin', 'viewer'].includes(role)) {
  throw new Error('Set a valid SEED_EMAIL and SEED_ROLE');
}
const passwordHash = await hashPassword(process.env.SEED_PASSWORD);
try {
  await mongoose.connect(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/mern_dashboard');
  await User.init();
  const result = await User.updateOne({ email }, { $setOnInsert: { email, role, passwordHash } }, { upsert: true });
  console.log(result.upsertedCount ? 'User created' : 'User already exists; unchanged');
} finally { await mongoose.disconnect(); }
