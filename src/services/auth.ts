import type { Page } from "puppeteer-core";
import { newPage } from "./browser.js";
import { env } from "../env.js";

interface LoginResult {
  success: boolean;
  token?: string;
  cookies?: Record<string, string>[];
  error?: string;
}

let cachedToken: string | null = null;
let cachedCookies: Record<string, string>[] = [];
let tokenTimestamp = 0;

const TOKEN_TTL_MS = 30 * 60 * 1000; // 30 min

async function waitForCloudflare(page: Page): Promise<void> {
  const maxWait = 30_000;
  const start = Date.now();

  while (Date.now() - start < maxWait) {
    const content = await page.content();
    const isChallenge =
      content.includes("cf-challenge") ||
      content.includes("Just a moment") ||
      content.includes("Checking your browser");

    if (!isChallenge) return;
    await new Promise((r) => setTimeout(r, 2000));
  }

  throw new Error("Cloudflare challenge did not resolve within timeout");
}

export async function login(
  username?: string,
  password?: string
): Promise<LoginResult> {
  const user = username ?? env.CRM_USERNAME;
  const pass = password ?? env.CRM_PASSWORD;
  let page: Page | null = null;

  try {
    page = await newPage();
    console.log(`[auth] Navigating to ${env.CRM_LOGIN_URL}`);
    await page.goto(env.CRM_LOGIN_URL, {
      waitUntil: "networkidle2",
      timeout: 60_000,
    });

    await waitForCloudflare(page);
    console.log("[auth] Cloudflare passed, filling login form");

    // Wait for the login form inputs
    await page.waitForSelector('input[name="username"], input[type="text"]', {
      timeout: 15_000,
    });

    // Try common selectors for username/password fields
    const usernameSelector =
      (await page.$('input[name="username"]'))
        ? 'input[name="username"]'
        : (await page.$('input[name="email"]'))
          ? 'input[name="email"]'
          : 'input[type="text"]';

    const passwordSelector =
      (await page.$('input[name="password"]'))
        ? 'input[name="password"]'
        : 'input[type="password"]';

    await page.type(usernameSelector, user, { delay: 50 });
    await page.type(passwordSelector, pass, { delay: 50 });

    // Click the submit button
    const submitSelector =
      (await page.$('button[type="submit"]'))
        ? 'button[type="submit"]'
        : (await page.$('input[type="submit"]'))
          ? 'input[type="submit"]'
          : "button";

    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle2", timeout: 30_000 }),
      page.click(submitSelector),
    ]);

    console.log("[auth] Login submitted, checking result");

    // Extract cookies/token
    const cookies = await page.cookies();
    const cookieList = cookies.map((c) => ({
      name: c.name,
      value: c.value,
      domain: c.domain,
    }));

    // Try to find a token in cookies or localStorage
    const token = await page.evaluate(() => {
      const ls = { ...localStorage };
      for (const [key, value] of Object.entries(ls)) {
        if (
          key.toLowerCase().includes("token") ||
          key.toLowerCase().includes("auth") ||
          key.toLowerCase().includes("session")
        ) {
          return value;
        }
      }
      return null;
    });

    const sessionCookie = cookies.find(
      (c) =>
        c.name.toLowerCase().includes("token") ||
        c.name.toLowerCase().includes("session") ||
        c.name.toLowerCase().includes("auth")
    );

    const finalToken = token ?? sessionCookie?.value ?? null;

    if (finalToken) {
      cachedToken = finalToken;
      cachedCookies = cookieList;
      tokenTimestamp = Date.now();
    }

    const currentUrl = page.url();
    const loginFailed =
      currentUrl.includes("login") && !currentUrl.includes("dashboard");

    if (loginFailed && !finalToken) {
      return { success: false, error: "Login failed — still on login page" };
    }

    return {
      success: true,
      token: finalToken ?? undefined,
      cookies: cookieList,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[auth] Login error:", message);
    return { success: false, error: message };
  } finally {
    if (page) await page.close().catch(() => {});
  }
}

export function getCachedToken(): {
  token: string | null;
  cookies: Record<string, string>[];
  expired: boolean;
} {
  const expired =
    !cachedToken || Date.now() - tokenTimestamp > TOKEN_TTL_MS;
  return { token: cachedToken, cookies: cachedCookies, expired };
}
