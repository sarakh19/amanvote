import { expect, test, type Page } from '@playwright/test';
import { ar } from '../../src/i18n/ar';
import { en } from '../../src/i18n/en';

test.use({ channel: 'chrome', isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

const sizes = [
  [1920, 1080],
  [1440, 900],
  [1366, 768],
  [1280, 720],
  [430, 932],
  [390, 844],
  [375, 667],
] as const;

async function openLogin(page: Page, language: 'ar' | 'en') {
  await page.addInitScript((value) => localStorage.setItem('amanvote_lang', value), language);
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          requiresOtp: true,
          challengeId: 'synthetic-layout-challenge',
          expiresIn: 120,
          attemptsRemaining: 2,
          maskedPhone: '+966***123',
        },
      },
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    }),
  );
  await page.goto('/login');
  await page.evaluate(() => document.fonts.ready);
}

async function openOtp(page: Page, language: 'ar' | 'en') {
  const text = language === 'ar' ? ar : en;
  await page.getByLabel(text.username, { exact: true }).fill('synthetic-voter');
  await page.getByLabel(text.password, { exact: true }).fill('synthetic-password');
  await page.getByRole('button', { name: text.login, exact: true }).click();
  await expect(page.getByLabel(text.step6DigitVerificationCode)).toBeVisible();
}

async function assertFit(page: Page, width: number, height: number, language: 'ar' | 'en') {
  await expect(page.locator('.auth-card-footer')).toBeInViewport({ ratio: 1 });
  const geometry = await page.evaluate(() => {
    const rect = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    return {
      viewport: { width: innerWidth, height: innerHeight },
      scroll: {
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      },
      card: rect('.auth-card'),
      visual: rect('.auth-visual'),
      brand: rect('.auth-visual-brand'),
      language: rect('.auth-language'),
      overflow: getComputedStyle(document.querySelector('.auth-fit')!).overflowY,
      controls: [
        ...document.querySelectorAll(
          '.auth-card input,.auth-card button,.auth-card a,.auth-card summary',
        ),
      ].map((el) => {
        const r = el.getBoundingClientRect();
        return { y: r.y, bottom: r.bottom, x: r.x, right: r.right };
      }),
      paperAnimation: getComputedStyle(document.querySelector('.auth-ballot-paper')!).animationName,
      ringAnimation: getComputedStyle(document.querySelector('.auth-ballot-ring')!)
        .animationDuration,
    };
  });
  expect(geometry.viewport).toEqual({ width, height });
  expect(geometry.scroll.width, JSON.stringify(geometry)).toBeLessThanOrEqual(width);
  expect(geometry.scroll.height, JSON.stringify(geometry)).toBeLessThanOrEqual(height + 1);
  expect(geometry.overflow).toBe('visible');
  expect(geometry.card.y).toBeGreaterThanOrEqual(0);
  expect(geometry.card.bottom).toBeLessThanOrEqual(height);
  for (const control of geometry.controls) {
    expect(control.y).toBeGreaterThanOrEqual(geometry.card.y);
    expect(control.bottom).toBeLessThanOrEqual(geometry.card.bottom + 1);
    expect(control.x).toBeGreaterThanOrEqual(geometry.card.x);
    expect(control.right).toBeLessThanOrEqual(geometry.card.right + 1);
  }
  if (width > 900) {
    expect(
      language === 'ar' ? geometry.visual.x > geometry.card.x : geometry.visual.x < geometry.card.x,
    ).toBe(true);
  } else {
    expect(geometry.visual.bottom).toBeLessThanOrEqual(geometry.card.y);
  }
  const brand = geometry.brand,
    switchRect = geometry.language;
  expect(
    brand.right <= switchRect.x ||
      switchRect.right <= brand.x ||
      brand.bottom <= switchRect.y ||
      switchRect.bottom <= brand.y,
  ).toBe(true);
  expect(geometry.paperAnimation).toBe('auth-fit-paper');
  expect(geometry.ringAnimation).toBe('18s');
}

for (const language of ['ar', 'en'] as const) {
  for (const [width, height] of sizes) {
    test(`${language} Login and OTP fit ${width}x${height}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await openLogin(page, language);
      await assertFit(page, width, height, language);
      await page.screenshot({ path: info.outputPath(`login-${language}-${width}x${height}.png`) });
      await openOtp(page, language);
      await assertFit(page, width, height, language);
      await page.screenshot({ path: info.outputPath(`otp-${language}-${width}x${height}.png`) });
    });
  }
}

test('small keyboard viewport keeps every OTP control reachable without clipping', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openLogin(page, 'en');
  await openOtp(page, 'en');
  await page.setViewportSize({ width: 375, height: 360 });
  await page.locator('.auth-card-footer').scrollIntoViewIfNeeded();
  await expect(page.locator('.auth-card-footer')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('expanded help and a narrow accessibility viewport can scroll to every control', async ({
  page,
}) => {
  await page.setViewportSize({ width: 280, height: 500 });
  await openLogin(page, 'en');
  await page.getByText('Need help?', { exact: true }).click();
  await expect(page.locator('.auth-help[open]')).toBeVisible();
  await page.locator('.auth-card-footer').scrollIntoViewIfNeeded();
  await expect(page.locator('.auth-card-footer')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Login', exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Login', exact: true })).toBeInViewport({
    ratio: 1,
  });
});

test('paper returns smoothly and reduced motion disables decorative animations', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openLogin(page, 'ar');
  const paper = page.locator('.auth-ballot-paper');
  await expect(paper).toHaveCSS('animation-duration', '3s');
  const first = await paper.evaluate((element) => getComputedStyle(element).transform);
  await expect
    .poll(() => paper.evaluate((element) => getComputedStyle(element).transform))
    .not.toBe(first);
  await expect(page.locator('.amanvote-ridge').first()).toHaveCSS('animation-duration', '4.5s');
  const ringFits = await page.locator('.auth-ballot-ring').evaluate((element) => {
    for (const animation of element.getAnimations()) animation.currentTime = 4500;
    const ring = element.getBoundingClientRect();
    const scene = element.closest('svg')!.getBoundingClientRect();
    return ring.top >= scene.top && ring.bottom <= scene.bottom;
  });
  expect(ringFits).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(paper).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.auth-ballot-ring')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.amanvote-ridge').first()).toHaveCSS('stroke-dashoffset', '0px');
});
