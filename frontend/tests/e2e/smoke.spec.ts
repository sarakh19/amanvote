import { expect, test } from '@playwright/test';

test.use({ channel: 'chrome' });

// Requires a running dev server and installed browsers; not part of `npm test`.
test('landing page renders RTL Arabic', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/صوتك أمانة،\s*وخصوصيتك حق\./);
});
