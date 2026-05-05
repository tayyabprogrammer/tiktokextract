import express from 'express';
import {
  triggerScrape,
  getVideos,
  getUnprocessedVideos,
  updateSentiment,
  getStats,
  getVideoById
} from '../controllers/scrapeController.js';

const router = express.Router();

// Scraping
router.post('/scrape', triggerScrape);                    // Manual trigger

// Videos
router.get('/videos', getVideos);                         // All videos (paginated)
router.get('/videos/unprocessed', getUnprocessedVideos);  // Python ke liye
router.get('/videos/:videoId', getVideoById);             // Single video

// Sentiment update (Python model se call hoga)
router.patch('/videos/sentiment', updateSentiment);

// Stats
router.get('/stats', getStats);

export default router;