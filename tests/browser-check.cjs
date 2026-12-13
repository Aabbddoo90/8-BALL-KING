const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const out = path.join(process.cwd(), 'test-results');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const failures = [];
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => failures.push('PAGE ERROR: ' + error.message));
  page.on('console', msg => { if (msg.type() === 'error') failures.push('CONSOLE ERROR: ' + msg.text()); });
  page.on('requestfailed', req => failures.push('REQUEST FAILED: ' + req.url() + ' ' + req.failure()?.errorText));

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(out, 'desktop-landscape.png'), fullPage: true });

  const canvas = page.locator('canvas').first();
  if (!(await canvas.count())) failures.push('No canvas found: game canvas may be missing/blank.');
  else {
    const rect = await canvas.boundingBox();
    if (!rect || rect.width < 300 || rect.height < 150) failures.push('Canvas is too small or invisible: ' + JSON.stringify(rect));
    const pixels = await canvas.evaluate(el => {
      const c = document.createElement('canvas'); c.width = 32; c.height = 32;
      const ctx = c.getContext('2d');
      try { ctx.drawImage(el, 0, 0, 32, 32); return [...ctx.getImageData(0,0,32,32).data].some(v => v !== 0); }
      catch (_) { return null; }
    });
    if (pixels === false) failures.push('Canvas appears fully transparent/blank.');
  }

  // Exercise cue aiming/pull/release with a drag in the canvas center region.
  if (await canvas.count()) {
    const rect = await canvas.boundingBox();
    if (rect) {
      const x = rect.x + rect.width * 0.53, y = rect.y + rect.height * 0.52;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x - 55, y + 12, { steps: 8 });
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(out, 'desktop-cue-pulled.png') });
      await page.mouse.move(x + 90, y - 15, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(out, 'desktop-after-shot.png') });
    }
  }

  await page.setViewportSize({ width: 800, height: 360 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(out, 'mobile-landscape.png'), fullPage: true });
  const mobileRect = await canvas.boundingBox();
  if (!mobileRect || mobileRect.width < 250 || mobileRect.height < 120) failures.push('Landscape mobile canvas sizing failed: ' + JSON.stringify(mobileRect));

  const report = {
    result: failures.length ? 'FAIL' : 'PASS',
    failures,
    canvases: await page.locator('canvas').count(),
    desktopViewport: '960x540',
    landscapeMobileViewport: '800x360',
    screenshots: ['desktop-landscape.png', 'desktop-cue-pulled.png', 'desktop-after-shot.png', 'mobile-landscape.png']
  };
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  if (failures.length) process.exit(1);
})().catch(error => { console.error(error); process.exit(1); });
