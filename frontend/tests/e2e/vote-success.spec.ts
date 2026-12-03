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

async function vote(page: Page, language: 'ar' | 'en') {
  const t = language === 'ar' ? ar : en;
  await page.addInitScript((value) => localStorage.setItem('amanvote_lang', value), language);
  await page.goto('/login?demo=1');
  await page.getByLabel(t.username, { exact: true }).fill('voter');
  await page.getByLabel(t.password, { exact: true }).fill('DemoPassword123!');
  await page.getByRole('button', { name: t.login, exact: true }).click();
  await page.getByLabel(t.step6DigitVerificationCode).fill('123456');
  await page.getByRole('button', { name: t.verifyAndContinue }).click();
  await page.getByRole('link', { name: t.viewCandidatesAndVote }).click();
  const next = page.getByRole('button', { name: t.continueToReviewSelection });
  await expect(next).toBeDisabled();
  await page.getByRole('button', { name: t.selectCandidate, exact: true }).first().click();
  await next.click();
  await expect(page.locator('.vote-celebration')).toHaveCount(0);
  await page.getByRole('button', { name: t.confirmVote, exact: true }).click();
  await expect(page.locator('.vote-celebration')).toBeAttached();
}

for (const language of ['ar', 'en'] as const) {
  test(`confirmed demo success fits all viewports in ${language} without replaying on translation`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await vote(page, language);
    const svg = page.locator('.vs-svg');
    await expect(svg.locator('text')).toHaveText('VOTE');
    await expect(svg.locator('.vs-ridge')).toHaveCount(7);
    await expect(svg.locator('.vs-burst')).toHaveCount(36);
    await page.waitForTimeout(2450);
    await page.screenshot({ path: `test-results/success-${language}-sealed.png` });
    await page.waitForTimeout(1450);
    await page.screenshot({ path: `test-results/success-${language}-burst.png` });
    await page.waitForTimeout(3200);
    const timing = await page
      .locator('.vs-envelope')
      .evaluate((el) => el.getAnimations()[0]?.startTime);
    const pieces = await page.locator('.vs-particles').innerHTML();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      await expect(page.locator('.vs-actions')).toBeInViewport({ ratio: 1 });
      const geometry = await page.evaluate(() => ({
        w: document.documentElement.scrollWidth,
        h: document.documentElement.scrollHeight,
        vw: innerWidth,
        vh: innerHeight,
      }));
      expect(geometry.w, JSON.stringify(geometry)).toBeLessThanOrEqual(width);
      expect(geometry.h, JSON.stringify(geometry)).toBeLessThanOrEqual(height + 1);
      await page.screenshot({
        path: `test-results/success-${language}-${width}x${height}.png`,
        fullPage: true,
      });
    }
    const t = language === 'ar' ? ar : en;
    const other = language === 'ar' ? en : ar;
    await page.getByRole('button', { name: t.switchLanguage }).click();
    await expect(page.getByRole('heading', { name: other.sealedVoteTitle })).toBeVisible();
    expect(
      await page.locator('.vs-envelope').evaluate((el) => el.getAnimations()[0]?.startTime),
    ).toBe(timing);
    expect(await page.locator('.vs-particles').innerHTML()).toBe(pieces);
    await expect(page.locator('.vs-envelope')).toHaveCSS('opacity', '0');
    await expect(page.locator('.vs-badge')).toHaveCSS('opacity', '1');
    await page.getByRole('link', { name: other.backToHome, exact: true }).click();
    await expect(page.getByRole('link', { name: other.viewCandidatesAndVote })).toHaveCount(0);
  });
}

test('mobile reduced-motion success preserves readable controls and logout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await vote(page, 'ar');
  await expect(page.getByRole('heading', { name: ar.sealedVoteTitle })).toBeVisible();
  await expect(page.locator('.vs-actions')).toBeInViewport({ ratio: 1 });
  expect(
    await page
      .locator('.vote-celebration')
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
  await expect(page.locator('.vs-ridge').first()).toHaveCSS('stroke-dashoffset', '0px');
  await page.getByRole('button', { name: ar.logout, exact: true }).last().click();
  await expect(page).toHaveURL(/\/login/);
});
