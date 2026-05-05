import cron from 'node-cron';
import Video from '../models/Video.js';
import Queue from '../models/Queue.js';
import { scrapeVideoLinks, scrapeVideoData } from './Scraper.js';

let isRunning = false;
let schedulerJob = null;

// Last scraped URL memory (per profile)
const lastScrapedUrls = {};

// Get next user to process from queue
const getNextUserFromQueue = async () => {
  try {
    const now = new Date();
    
    const nextUser = await Queue.findOne({
      status: { $in: ['pending', 'active', 'failed'] },
      $or: [
        { nextScrapeAt: { $lte: now } },
        { nextScrapeAt: null },
        { status: 'pending' },
        { status: 'failed', errorCount: { $lt: 3 } }
      ]
    }).sort({ 
      status: 1,
      nextScrapeAt: 1,
      addedAt: 1 
    });
    
    return nextUser;
  } catch (error) {
    console.error('Error getting next user from queue:', error.message);
    return null;
  }
};

// Update user in queue after scrape
const updateUserInQueue = async (username, result, error = null) => {
  try {
    const nextScrapeDate = new Date(Date.now() + parseInt(process.env.SCRAPE_INTERVAL_MINUTES || 15) * 60 * 1000);
    
    if (error) {
      await Queue.updateOne(
        { username },
        { 
          $set: {
            status: 'failed',
            lastScrapedAt: new Date(),
            nextScrapeAt: nextScrapeDate,
            lastError: error.message,
            updatedAt: new Date()
          },
          $inc: { errorCount: 1 }
        }
      );
    } else {
      await Queue.updateOne(
        { username },
        { 
          $set: {
            status: 'active',
            lastScrapedAt: new Date(),
            nextScrapeAt: nextScrapeDate,
            lastVideoCount: result.newVideos || 0,
            errorCount: 0,
            lastError: null,
            updatedAt: new Date()
          },
          $inc: { totalVideosScraped: result.newVideos || 0 }
        }
      );
    }
    
    console.log(`📅 Next scrape for @${username}: ${nextScrapeDate.toLocaleTimeString()}`);
  } catch (error) {
    console.error(`Error updating queue for ${username}:`, error.message);
  }
};

// Run scrape job for a specific profile
export const runScrapeJob = async (profile) => {
  console.log(`\n🚀 Scrape job started for @${profile} — ${new Date().toLocaleTimeString()}`);
  
  if (isRunning) {
    console.log('⏳ Previous job still running, skipping...');
    return { skipped: true, profile };
  }

  isRunning = true;

  try {
    const limit = parseInt(process.env.VIDEOS_PER_RUN) || 20;
    const stopAtUrl = lastScrapedUrls[profile] || null;

    const { links, stopped } = await scrapeVideoLinks(profile, limit, stopAtUrl);

    if (links.length === 0) {
      console.log('📭 No new videos found this run');
      isRunning = false;
      return { newVideos: 0, profile };
    }

    if (!lastScrapedUrls[profile]) {
      lastScrapedUrls[profile] = links[0];
      console.log(`📌 Checkpoint set: ${links[0]}`);
    }

    const existingUrls = await Video.find(
      { url: { $in: links } },
      { url: 1 }
    ).lean();
    const existingSet = new Set(existingUrls.map(v => v.url));

    const newLinks = links.filter(url => !existingSet.has(url));
    console.log(`🆕 New videos to save: ${newLinks.length}`);

    if (newLinks.length === 0) {
      console.log('✅ All links already in DB');
      isRunning = false;
      return { newVideos: 0, profile };
    }

    let savedCount = 0;
    for (const url of newLinks) {
      const videoData = await scrapeVideoData(url, profile);
      if (!videoData) continue;

      try {
        await Video.create(videoData);
        savedCount++;
        console.log(`💾 Saved [${savedCount}/${newLinks.length}]: ${videoData.videoId}`);
      } catch (err) {
        if (err.code === 11000) {
          console.log(`⚠️ Duplicate skipped: ${url}`);
        } else {
          console.error(`❌ Save error: ${err.message}`);
        }
      }

      await new Promise(r => setTimeout(r, 500));
    }

    if (links.length > 0) {
      lastScrapedUrls[profile] = links[0];
    }

    console.log(`✅ Job done — ${savedCount} videos saved for @${profile}\n`);
    isRunning = false;
    return { newVideos: savedCount, profile };

  } catch (err) {
    console.error(`❌ Job error for @${profile}:`, err.message);
    isRunning = false;
    return { error: err.message, profile, newVideos: 0 };
  }
};

// Process next user from queue
export const processNextUser = async () => {
  const nextUser = await getNextUserFromQueue();
  
  if (!nextUser) {
    console.log('📭 No pending users in queue');
    return { processed: false };
  }
  
  // Check if it's time to scrape
  const now = new Date();
  if (nextUser.nextScrapeAt && nextUser.nextScrapeAt > now && nextUser.status !== 'pending') {
    console.log(`⏳ @${nextUser.username} - Next scrape at ${nextUser.nextScrapeAt.toLocaleTimeString()}`);
    return { processed: false, waiting: true };
  }
  
  console.log(`\n🎯 Processing next user: @${nextUser.username}`);
  
  await Queue.updateOne(
    { username: nextUser.username },
    { $set: { status: 'processing', updatedAt: new Date() } }
  );
  
  try {
    const result = await runScrapeJob(nextUser.username);
    await updateUserInQueue(nextUser.username, result);
    console.log(`✅ Completed for @${nextUser.username} - ${result.newVideos || 0} new videos`);
    return { processed: true, username: nextUser.username, newVideos: result.newVideos };
  } catch (error) {
    console.error(`❌ Failed for @${nextUser.username}:`, error.message);
    await updateUserInQueue(nextUser.username, { newVideos: 0 }, error);
    return { processed: false, username: nextUser.username, error: error.message };
  }
};

// Scheduler - runs every minute to check queue
export const startScheduler = () => {
  const intervalMinutes = parseInt(process.env.SCRAPE_INTERVAL_MINUTES) || 15;
  
  console.log(`⏰ Multi-user scheduler started — checking queue every minute`);
  console.log(`📊 Each user will be scraped every ${intervalMinutes} minutes`);
  console.log(`🎯 Max ${process.env.VIDEOS_PER_RUN || 20} videos per run\n`);

  setTimeout(() => {
    processNextUser();
  }, 5000);

  schedulerJob = cron.schedule('* * * * *', () => {
    processNextUser();
  });

  return schedulerJob;
};

export const stopScheduler = () => {
  if (schedulerJob) {
    schedulerJob.stop();
    console.log('🛑 Scheduler stopped');
  }
};

export const getLastUrls = () => lastScrapedUrls;