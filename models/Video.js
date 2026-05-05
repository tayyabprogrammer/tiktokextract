import mongoose from 'mongoose';

const videoSchema = new mongoose.Schema({
  url: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  videoId: {
    type: String,
    unique: true,
    sparse: true
  },
  profile: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  hashtags: {
    type: [String],
    default: []
  },
  likes: {
    type: String,
    default: '0'
  },
  comments: {
    type: String,
    default: '0'
  },
  shares: {
    type: String,
    default: '0'
  },
  author: {
    type: String,
    default: ''
  },
  // Sentiment analysis ke liye ready fields (baad mein use hoge)
  sentimentScore: {
    type: Number,
    default: null
  },
  sentimentLabel: {
    type: String,
    enum: ['positive', 'negative', 'neutral', null],
    default: null
  },
  sentimentProcessed: {
    type: Boolean,
    default: false
  },
  scrapedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for fast queries
videoSchema.index({ profile: 1, scrapedAt: -1 });
videoSchema.index({ sentimentProcessed: 1 });

const Video = mongoose.model('Video', videoSchema);
export default Video;