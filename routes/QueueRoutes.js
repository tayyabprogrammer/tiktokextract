import express from 'express';
import Queue from '../models/Queue.js';

const router = express.Router();

// Add user to queue
router.post('/add', async (req, res) => {
  try {
    const { username } = req.body;
    
    if (!username || username.trim() === '') {
      return res.status(400).json({ 
        success: false, 
        error: 'Username is required' 
      });
    }

    const normalizedUsername = username.toLowerCase().replace('@', '');
    
    // Check if user already exists
    let existingUser = await Queue.findOne({ username: normalizedUsername });
    
    if (existingUser) {
      // If user exists and is not active, reset to pending
      if (existingUser.status === 'failed') {
        existingUser.status = 'pending';
        existingUser.errorCount = 0;
        existingUser.lastError = null;
        await existingUser.save();
        
        return res.json({
          success: true,
          message: `User @${normalizedUsername} re-added to queue`,
          status: existingUser.status
        });
      }
      
      return res.json({
        success: true,
        message: `User @${normalizedUsername} already in queue`,
        status: existingUser.status,
        nextScrapeAt: existingUser.nextScrapeAt
      });
    }
    
    // Create new queue entry
    const newUser = await Queue.create({
      username: normalizedUsername,
      status: 'pending',
      nextScrapeAt: new Date() // Will scrape immediately
    });
    
    res.json({
      success: true,
      message: `User @${normalizedUsername} added to queue`,
      status: newUser.status
    });
    
  } catch (error) {
    console.error('Queue add error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Get user queue status
router.get('/status/:username', async (req, res) => {
  try {
    const { username } = req.params;
    const normalizedUsername = username.toLowerCase().replace('@', '');
    
    const user = await Queue.findOne({ username: normalizedUsername });
    
    if (!user) {
      return res.json({
        success: true,
        inQueue: false,
        message: 'User not in queue'
      });
    }
    
    res.json({
      success: true,
      inQueue: true,
      username: user.username,
      status: user.status,
      lastScrapedAt: user.lastScrapedAt,
      nextScrapeAt: user.nextScrapeAt,
      totalVideosScraped: user.totalVideosScraped
    });
    
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get all users in queue (admin)
router.get('/all', async (req, res) => {
  try {
    const users = await Queue.find({})
      .sort({ status: 1, nextScrapeAt: 1 })
      .select('-__v');
    
    res.json({
      success: true,
      total: users.length,
      users
    });
    
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Remove user from queue
router.delete('/remove/:username', async (req, res) => {
  try {
    const { username } = req.params;
    const normalizedUsername = username.toLowerCase().replace('@', '');
    
    const result = await Queue.deleteOne({ username: normalizedUsername });
    
    res.json({
      success: true,
      deleted: result.deletedCount > 0
    });
    
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;