import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import dns from 'node:dns';
import connectDB from './config/db.js';
import scrapeRoutes from './routes/scrapeRoutes.js';
import queueRoutes from './routes/queueRoutes.js';
import { startScheduler } from './services/scheduler.js';

// ✅ DNS Settings - Same as sentiment analyzer
dns.setServers(['8.8.8.8', '8.8.4.4']);
dns.setDefaultResultOrder('ipv4first');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:9000'],
  credentials: true
}));
app.use(express.json());

// Routes
app.use('/api', scrapeRoutes);
app.use('/api/queue', queueRoutes);

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'running',
    message: 'TikTok Scraper API - Multi-User Mode',
    endpoints: {
      'POST /api/queue/add': 'Add user to scraping queue',
      'GET /api/queue/status/:username': 'Check user status',
      'GET /api/queue/all': 'All users in queue',
      'DELETE /api/queue/remove/:username': 'Remove user from queue',
      'POST /api/scrape': 'Manual scrape (with body: {profile})',
      'GET /api/videos': 'All videos (?profile=&page=&limit=)',
      'GET /api/stats': 'Stats overview'
    }
  });
});

// Start server
const start = async () => {
  await connectDB();
  
  app.listen(PORT, () => {
    console.log(`\n🚀 Scraper Server running on http://localhost:${PORT}`);
    console.log(`📊 MongoDB: ${process.env.MONGODB_URI}`);
    console.log(`🎯 Multi-user mode enabled - Queue system active\n`);
  });
  
  // Start multi-user scheduler
  startScheduler();
};

start();