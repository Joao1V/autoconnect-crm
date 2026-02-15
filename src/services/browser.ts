import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import type { Browser, Page } from "puppeteer-core";
import { env } from "../env.js";

puppeteer.use(StealthPlugin());

let browser: Browser | null = null;

export async function launchBrowser(): Promise<Browser> {
  if (browser && browser.connected) return browser;

  const launchOptions: Record<string, unknown> = {
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--window-size=1280,800",
    ],
  };

  if (env.CHROME_PATH) {
    launchOptions.executablePath = env.CHROME_PATH;
  }

  browser = await (puppeteer as any).launch(launchOptions);
  return browser!;
}

export async function newPage(): Promise<Page> {
  const b = await launchBrowser();
  const page = await b.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  );
  return page;
}

export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}
