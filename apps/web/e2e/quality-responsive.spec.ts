import { expect, test } from '@playwright/test';

test.describe('WorkforceOS Complete Quality, SEO, Icons, 404 & Mobile Responsiveness', () => {
  test('serves favicon and apple-icon assets with HTTP 200', async ({ request }) => {
    for (const iconPath of [
      '/favicon.ico',
      '/favicon-16x16.png',
      '/favicon-32x32.png',
      '/icon.png',
      '/apple-icon.png',
    ]) {
      const response = await request.get(iconPath);
      expect(response.status(), `Expected HTTP 200 for ${iconPath}`).toBe(200);
    }
  });

  test('renders custom HTTP 404 page with working recovery navigation', async ({ page }) => {
    const response = await page.goto('/nonexistent-route-verification');
    expect(response?.status()).toBe(404);
    await expect(page.getByText('ERROR 404')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Return to/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Go Back' })).toBeVisible();
    await page.getByRole('link', { name: /Return to/i }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('provides distinct page metadata, clickable brand logos, and accurate copyright year', async ({ page }) => {
    const currentYear = String(new Date().getFullYear());

    await page.goto('/');
    await expect(page).toHaveTitle('WorkforceOS | Complete HR Management Platform');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /index,\s*follow/);
    await expect(page.locator('footer')).toContainText(`© ${currentYear} WorkforceOS. All rights reserved.`);
    await expect(page.locator('header a[href="/"]').first()).toBeVisible();

    await page.goto('/login');
    await expect(page).toHaveTitle('Sign In | WorkforceOS');
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Sign in with your organizational credentials/);
    await expect(page.locator('a[href="/"]').first()).toBeVisible();

    await page.goto('/legal');
    await expect(page).toHaveTitle('Legal & Privacy Center | WorkforceOS');
    await expect(page.locator('footer')).toContainText(`© ${currentYear} WorkforceOS. All rights reserved.`);

    await page.goto('/legal/privacy');
    await expect(page).toHaveTitle('Privacy Policy | WorkforceOS');
    await page.locator('header a[href="/"]').first().click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('supports touch-friendly mobile drawers with body scroll lock, Escape close, and zero horizontal overflow at 320px', async ({
    page,
    context,
  }) => {
    await context.clearCookies();
    await page.setViewportSize({ width: 320, height: 680 });

    // 1. Public Landing mobile drawer & overflow check
    await page.goto('/');
    const rej = page.getByTestId('cookie-reject-btn');
    if (await rej.isVisible().catch(() => false)) await rej.click();

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Open menu' }).click();
    const landingDrawer = page.getByRole('dialog', { name: 'Mobile navigation' });
    await expect(landingDrawer).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(landingDrawer).toBeHidden();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('');

    // 2. Public Legal mobile drawer & overflow check
    await page.goto('/legal/privacy');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Open legal navigation menu' }).click();
    const legalDrawer = page.getByRole('dialog', { name: 'Legal navigation drawer' });
    await expect(legalDrawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(legalDrawer).toBeHidden();

    // 3. Sign in and verify internal routes metadata, clickable logo -> /dashboard, drawer lock, and zero overflow
    await page.goto('/login');
    await page.locator('#email').fill('hr.admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });

    const internalChecks = [
      { route: '/dashboard', title: 'Executive Dashboard | WorkforceOS' },
      { route: '/payroll/statutory', title: 'Statutory Compliance Rules | WorkforceOS' },
      { route: '/shifts/schedule', title: 'Shift Roster Schedule | WorkforceOS' },
      { route: '/my-attendance', title: 'My Attendance & Work Mode | WorkforceOS' },
      { route: '/onboarding', title: 'Employee Onboarding | WorkforceOS' },
    ];

    for (const item of internalChecks) {
      await page.goto(item.route);
      await page.waitForLoadState('networkidle').catch(() => {});
      await expect(page).toHaveTitle(item.title);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex,\s*nofollow/);
      const noOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
      expect(noOverflow, `Horizontal overflow detected on ${item.route} at 320px`).toBe(true);
    }

    // Authenticated mobile hamburger drawer lock & Escape close
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Open navigation' }).click();
    const appDrawer = page.getByRole('dialog', { name: 'Workspace navigation' });
    await expect(appDrawer).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
    await expect(appDrawer.getByRole('link', { name: /WorkforceOS home/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(appDrawer).toBeHidden();
    await expect(async () => {
      expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
    }).toPass();
  });
});
