import Video from '../models/Video.js';
import { runScrapeJob } from '../services/scheduler.js';
import { getLastUrls } from '../services/scheduler.js';

// Manual scrape trigger
export const triggerScrape = async (req, res) => {
  try {
    const profile = req.body.profile || process.env.TIKTOK_PROFILE;
    const result = await runScrapeJob(profile);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Saari videos get karo (pagination + filter)
export const getVideos = async (req, res) => {
  try {
    const {
      profile,
      page = 1,
      limit = 20,
      sentimentProcessed,
      sortBy = 'scrapedAt',
      order = 'desc'
    } = req.query;

    const filter = {};
    if (profile) filter.profile = profile;
    if (sentimentProcessed !== undefined) {
      filter.sentimentProcessed = sentimentProcessed === 'true';
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sortOrder = order === 'asc' ? 1 : -1;

    const [videos, total] = await Promise.all([
      Video.find(filter)
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(parseInt(limit))
        .lean(),
      Video.countDocuments(filter)
    ]);

    res.json({
      success: true,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / parseInt(limit)),
      videos
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Sentiment analysis ke liye unprocessed videos
export const getUnprocessedVideos = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const profile = req.query.profile;

    const filter = { sentimentProcessed: false };
    if (profile) filter.profile = profile;

    const videos = await Video.find(filter)
      .select('_id url videoId description hashtags likes comments shares author profile scrapedAt')
      .limit(limit)
      .lean();

    res.json({
      success: true,
      count: videos.length,
      videos
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Python model se sentiment result update karo
export const updateSentiment = async (req, res) => {
  try {
    const { videoId, sentimentScore, sentimentLabel } = req.body;

    if (!videoId) {
      return res.status(400).json({ success: false, error: 'videoId required' });
    }

    const updated = await Video.findOneAndUpdate(
      { videoId },
      {
        sentimentScore,
        sentimentLabel,
        sentimentProcessed: true
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Video not found' });
    }

    res.json({ success: true, video: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Stats
export const getStats = async (req, res) => {
  try {
    const profile = req.query.profile;
    const filter = profile ? { profile } : {};

    const [total, processed, unprocessed, profileBreakdown] = await Promise.all([
      Video.countDocuments(filter),
      Video.countDocuments({ ...filter, sentimentProcessed: true }),
      Video.countDocuments({ ...filter, sentimentProcessed: false }),
      Video.aggregate([
        { $group: { _id: '$profile', count: { $sum: 1 } } }
      ])
    ]);

    const lastUrls = getLastUrls();

    res.json({
      success: true,
      stats: {
        total,
        processed,
        unprocessed,
        profileBreakdown,
        checkpoints: lastUrls
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Single video by videoId
export const getVideoById = async (req, res) => {
  try {
    const video = await Video.findOne({ videoId: req.params.videoId }).lean();
    if (!video) {
      return res.status(404).json({ success: false, error: 'Video not found' });
    }
    res.json({ success: true, video });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};