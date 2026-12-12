#!/usr/bin/env node
/**
 * Controla Chrome del VM vía CDP (puerto 9399).
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CDP = process.env.CHROME_CDP_URL || 'http://127.0.0.1:9399';
const ART = '/opt/cursor/artifacts';

async function shot(page, name) {
  fs.mkdirSync(ART, { recursive: true });
  const p = path.join(ART, name);
  await page.screenshot({ path: p, fullPage: false });
  console.log('screenshot:', p);
}

const browser = await chromium.connectOverCDP(CDP);
const ctx = browser.contexts()[0] || (await browser.newContext());
let page = ctx.pages().find((p) => p.url().includes('vercel.com')) || ctx.pages()[0];
if (!page) page = await ctx.newPage();

console.log('CDP pages:', ctx.pages().map((p) => p.url()).join('\n  '));

await page.goto('https://vercel.com/nuevahabitat/nuevahabitat/settings/environment-variables', {
  waitUntil: 'domcontentloaded',
  timeout: 120000,
});
await page.waitForTimeout(3000);
await shot(page, 'browser-vercel-env.png');
console.log('URL:', page.url());
console.log('Title:', await page.title());

const bodyText = await page.locator('body').innerText();
if (/sign in|log in|continue with/i.test(bodyText) && page.url().includes('login')) {
  console.log('STATE: not logged in — intento GitHub OAuth…');
  const gh = page.getByRole('button', { name: /github/i }).first();
  if (await gh.count()) {
    await gh.click();
    await page.waitForTimeout(5000);
    await shot(page, 'browser-after-github-click.png');
    console.log('URL after GH:', page.url());
  }
} else if (bodyText.includes('Environment Variables') || bodyText.includes('NH_PANEL')) {
  console.log('STATE: parece dashboard Vercel con env vars');
}

await browser.close();