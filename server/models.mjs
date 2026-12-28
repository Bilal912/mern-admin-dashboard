import mongoose from 'mongoose';
const event = new mongoose.Schema({
  action: { type: String, required: true },
  actor: { type: String, required: true },
  at: { type: Date, required: true }
}, { _id: false });
const user = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'viewer'], required: true }
}, { timestamps: true });
const project = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 100 },
  status: { type: String, enum: ['planned', 'active', 'completed'], default: 'planned' },
  events: { type: [event], default: [] }
}, { timestamps: true });
export const User = mongoose.model('User', user);
export const Project = mongoose.model('Project', project);
export const validId = id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);
export const repository = {
  async userByEmail(email) { return User.findOne({ email }).select('+passwordHash').lean(); },
  async userById(id) { return validId(id) ? User.findById(id).lean() : null; },
  async list() { return Project.find().select('-events').sort({ createdAt: -1 }).limit(500).lean(); },
  async create(name, status, actor) {
    const doc = await Project.create({ name, status, events: [{ action: 'created', actor, at: new Date() }] });
    return doc.toObject();
  },
  async update(id, patch, actor) {
    if (!validId(id)) return null;
    return Project.findByIdAndUpdate(id, {
      $set: patch, $push: { events: { action: 'updated', actor, at: new Date() } }
    }, { new: true, runValidators: true }).lean();
  },
  async audit() {
    return Project.aggregate([
      { $unwind: '$events' },
      { $sort: { 'events.at': -1 } },
      { $limit: 100 },
      { $project: { _id: 0, project: '$name', action: '$events.action', actor: '$events.actor', at: '$events.at' } }
    ]);
  }
};
