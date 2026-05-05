import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';

puppeteer.use(StealthPlugin());

// TikTok video URL se videoId extract karo
const extractVideoId = (url) => {
  const match = url.match(/\/video\/(\d+)/);
  return match ? match[1] : null;
};

// Hashtags description se nikalo
const extractHashtags = (text) => {
  const matches = text.match(/#[\w\u0600-\u06FF]+/g);
  return matches ? [...new Set(matches)] : [];
};

// Profile ki liked tab se video links nikalo (FAST - sirf links)
export const scrapeVideoLinks = async (profile, limit = 20, stopAtUrl = null) => {
  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );
    await page.setViewport({ width: 1280, height: 800 });

    console.log(`🔍 Going to profile: @${profile}`);
    await page.goto(`https://www.tiktok.com/@${profile}`, {
      waitUntil: 'networkidle2',
      timeout: 30000
    });

    await new Promise(r => setTimeout(r, 4000));

    // Liked tab click
    const clicked = await page.evaluate(() => {
      const spans = document.querySelectorAll('span');
      for (let span of spans) {
        if (span.textContent.trim() === 'Liked') {
          span.click();
          return true;
        }
      }
      return false;
    });

    if (!clicked) {
      console.log('⚠️ Liked tab not found — profile may be private');
      return { links: [], stopped: false };
    }

    await new Promise(r => setTimeout(r, 3000));

    // Scroll karke links nikalo (FAST - sirf links)
    const allLinks = new Set();
    let noChangeCount = 0;
    let reachedStopUrl = false;

    while (allLinks.size < limit && noChangeCount < 4) {
      const links = await page.evaluate(() => {
        return [...document.querySelectorAll('a[href*="/video/"]')].map(a => a.href);
      });

      let foundStop = false;
      for (const link of links) {
        if (stopAtUrl && link.includes(extractVideoId(stopAtUrl))) {
          foundStop = true;
          reachedStopUrl = true;
          break;
        }
        allLinks.add(link);
      }

      if (foundStop) break;

      const prevSize = allLinks.size;
      if (allLinks.size === prevSize) {
        noChangeCount++;
      } else {
        noChangeCount = 0;
      }

      await page.evaluate(() => window.scrollBy(0, 1500));
      await new Promise(r => setTimeout(r, 1500)); // Faster scroll
    }

    console.log(`📎 Total links found: ${allLinks.size}`);
    return {
      links: [...allLinks].slice(0, limit),
      stopped: reachedStopUrl
    };

  } catch (err) {
    console.error('❌ Link scraping error:', err.message);
    return { links: [], stopped: false };
  } finally {
    if (browser) await browser.close();
  }
};

// Single video ka full data nikalo (SIRF BASIC INFO - no individual page visits)
export const scrapeVideoData = async (url, profile) => {
  // Ab ye function sirf URL se videoId extract karega
  // Koi browser launch nahi karega, timeout errors nahi ayenge
  
  const videoId = extractVideoId(url);
  if (!videoId) {
    console.error(`❌ Invalid URL: ${url}`);
    return null;
  }

  // Sirf basic info return karo
  return {
    url,
    videoId,
    profile,
    description: '',      // Empty
    hashtags: [],         // Empty array
    likes: '0',           // Default
    comments: '0',        // Default
    shares: '0',          // Default
    author: profile,
    scrapedAt: new Date()
  };
};