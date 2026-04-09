import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = path.join(process.cwd(), 'screenshots');

async function run() {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR);
  }

  console.log('Launching browser...');
  const browser = await puppeteer.launch({ defaultViewport: { width: 1280, height: 800 } });
  const page = await browser.newPage();
  
  console.log('Navigating to app...');
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

  // Let initial connection and dashboard load
  await new Promise(r => setTimeout(r, 2000));

  console.log('Grabbing tabs...');
  const tabs = await page.$$('.tab-btn');
  
  for (const tab of tabs) {
    const tabName = await tab.evaluate(el => el.dataset.tab);
    console.log(`Clicking ${tabName}...`);
    
    await tab.click();
    
    // Give it time to render the new panel and fetch data if applicable
    await new Promise(r => setTimeout(r, 1000));
    
    const screenshotPath = path.join(SCREENSHOT_DIR, `${tabName}.png`);
    await page.screenshot({ path: screenshotPath });
    console.log(`Saved screenshot for ${tabName}`);
  }

  await browser.close();
  console.log('Done!');
}

run().catch(console.error);
