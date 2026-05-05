import mongoose from 'mongoose';

const queueSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'active', 'failed'],
    default: 'pending'
  },
  lastScrapedAt: {
    type: Date,
    default: null
  },
  nextScrapeAt: {
    type: Date,
    default: null
  },
  lastVideoCount: {
    type: Number,
    default: 0
  },
  totalVideosScraped: {
    type: Number,
    default: 0
  },
  errorCount: {
    type: Number,
    default: 0
  },
  lastError: {
    type: String,
    default: null
  },
  addedAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes for faster queries
queueSchema.index({ status: 1, nextScrapeAt: 1 });
queueSchema.index({ username: 1 });

const Queue = mongoose.model('Queue', queueSchema);
export default Queue;