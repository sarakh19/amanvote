import { expect, test, type Page } from '@playwright/test';

test.use({ channel: 'chrome' });
test('mobile navigation supports keyboard focus and font enlargement', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByRole('heading', { name: 'نظرة عامة', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('aside')).toHaveAttribute('inert', '');
  await expect(page.locator('aside')).not.toBeInViewport();
  const menu = page.getByRole('button', { name: 'فتح القائمة' });
  await menu.click();
  await expect(page.getByRole('dialog', { name: 'قائمة مساحة العمل' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.getByRole('button', { name: /تكبير الخط/ }).click();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
    '20px',
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: /صوتك أمانة،\s*وخصوصيتك حق\./ }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.screenshot({ path: 'test-results/landing-mobile.png', fullPage: true });
});
async function login(page: Page, username: string) {
  await page.goto('/login?demo=1');
  await page.getByLabel('اسم المستخدم').fill(username);
  await page.getByLabel('كلمة المرور', { exact: true }).fill('DemoPassword123!');
  await page.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click();
}
test('voter completes OTP, selection and confirmation, then cannot vote again', async ({
  page,
}) => {
  await login(page, 'voter');
  await page.getByLabel('رمز التحقق المكون من ٦ أرقام').fill('123456');
  await page.getByRole('button', { name: 'تحقق وتابع' }).click();
  await page.getByRole('link', { name: 'استعراض المرشحين والتصويت' }).click();
  await expect(page.getByRole('button', { name: 'متابعة لمراجعة الاختيار' })).toBeDisabled();
  await page.getByRole('button', { name: 'اختيار المرشح', exact: true }).first().click();
  await page.getByRole('button', { name: 'متابعة لمراجعة الاختيار' }).click();
  await page.getByRole('button', { name: 'تأكيد التصويت', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'تم تسجيل صوتك بنجاح' })).toBeVisible();
  await page.getByRole('link', { name: 'العودة إلى انتخاباتي' }).click();
  await expect(page.getByText('تم تسجيل مشاركتك في هذه الانتخابات.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'استعراض المرشحين والتصويت' })).toHaveCount(0);
  await page.getByRole('link', { name: 'عرض النتائج' }).click();
  await expect(page.getByRole('heading', { name: 'نتائج الانتخابات' })).toBeVisible();
  await expect(page.getByText('المرشح الفائز')).toBeVisible();
});
test('admin dashboard is responsive across requested widths and results remain locked', async ({
  page,
}) => {
  await login(page, 'admin');
  await expect(page.getByRole('heading', { name: 'نظرة عامة', exact: true })).toBeVisible();
  await expect(page.getByText('الناخبون المؤهلون')).toBeVisible();
  for (const width of [375, 390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.screenshot({ path: `test-results/admin-${width}.png`, fullPage: true });
  }
  await page.getByRole('link', { name: 'النتائج والتقارير', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'النتائج محجوبة حاليًا' })).toBeVisible();
  await page
    .getByRole('combobox', { name: 'الانتخابات الحالية' })
    .selectOption({ label: 'انتخابات لجنة التطوير' });
  await expect(page.getByRole('heading', { name: 'نتائج الانتخابات' })).toBeVisible();
});
test('admin creates an upcoming election and adds a candidate', async ({ page }) => {
  await login(page, 'admin');
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.getByRole('link', { name: 'إدارة الانتخابات', exact: true }).click();
  await page.getByRole('button', { name: 'إنشاء انتخابات', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('اسم الانتخابات').fill('انتخابات اختبار الواجهة');
  await dialog.getByLabel('تاريخ ووقت البداية').fill('2028-01-10T10:00');
  await dialog.getByLabel('تاريخ ووقت النهاية').fill('2028-01-11T10:00');
  await dialog.getByRole('button', { name: 'حفظ الانتخابات' }).click();
  await expect(dialog).toHaveCount(0);
  const card = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'انتخابات اختبار الواجهة' }) });
  await card.getByRole('link', { name: 'إدارة الانتخابات' }).click();
  await page.getByRole('button', { name: 'إضافة مرشح', exact: true }).click();
  await page.getByRole('dialog').getByLabel('الاسم الكامل').fill('مرشح الاختبار');
  await page
    .getByRole('dialog')
    .getByLabel('النبذة والبرنامج الانتخابي')
    .fill('برنامج تجريبي واضح.');
  await page.getByRole('button', { name: 'حفظ المرشح' }).click();
  await expect(page.getByRole('heading', { name: 'مرشح الاختبار' })).toBeVisible();
});
test('Super Admin creates an organization and administrator without election navigation', async ({
  page,
}) => {
  await login(page, 'super');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(page.getByRole('heading', { name: 'نظرة عامة على المؤسسات' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'إدارة الانتخابات', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/super-admin-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'إدارة المؤسسات', exact: true }).click();
  await page.getByRole('button', { name: 'إضافة مؤسسة', exact: true }).click();
  await page.getByLabel('اسم المؤسسة', { exact: true }).fill('مؤسسة اختبار اصطناعية');
  await page.getByLabel('نوع المؤسسة').selectOption('COMMUNITY');
  await page.getByRole('button', { name: 'حفظ المؤسسة' }).click();
  await expect(page.getByText('مؤسسة اختبار اصطناعية', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'إنشاء مسؤول مؤسسة', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'المؤسسة', exact: true })
    .selectOption({ label: 'مؤسسة اختبار اصطناعية' });
  await page.getByLabel('الاسم الكامل').fill('مسؤول تجريبي');
  await page.getByLabel('اسم المستخدم').fill('synthetic_admin');
  await page.getByLabel('رقم الهاتف بالصيغة الدولية').fill('+966500000001');
  await page.getByLabel('كلمة المرور', { exact: true }).fill('DemoPassword123!');
  await page.getByRole('button', { name: 'إنشاء حساب المسؤول' }).click();
  await expect(
    page.getByText('تم إنشاء حساب مسؤول المؤسسة. سلّم بيانات الدخول عبر قناة معتمدة.'),
  ).toBeVisible();
  await expect(page.getByLabel('كلمة المرور', { exact: true })).toHaveValue('');
});
