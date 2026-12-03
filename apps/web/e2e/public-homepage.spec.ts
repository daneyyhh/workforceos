import { expect, test } from '@playwright/test';

test.describe('WorkforceOS Public Homepage & Enquiry E2E', () => {
  test('renders all 9 public sections cleanly, supports interactive previews, FAQ, pricing selection, and live Contact submission', async ({
    page,
    request,
    context,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await context.clearCookies();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const rej = page.getByTestId('cookie-reject-btn');
    if (await rej.isVisible().catch(() => false)) await rej.click();

    // 1. Navbar links
    const header = page.locator('header');
    await expect(header.getByRole('link', { name: 'Sign In' })).toBeVisible();
    await expect(header.getByRole('button', { name: 'Get Started' })).toBeVisible();

    // 2. Hero + interactive preview tabs
    await expect(page.getByRole('heading', { name: 'People Management. Simplified.' })).toBeVisible();
    await page.getByRole('tab', { name: 'Payroll Summary' }).click();
    await expect(page.getByText('Payroll Cycle & Statutory Calculation')).toBeVisible();

    // 3. About & Why sections
    await expect(page.getByRole('heading', { name: 'A Better Way to Manage Your Workforce.' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Everything Your People Operations Need. In One Place.' }),
    ).toBeVisible();

    // 4. Features filter
    await expect(page.getByRole('heading', { name: 'Powerful Features. One Connected Platform.' })).toBeVisible();
    await page.getByRole('tab', { name: 'Talent & Performance' }).click();
    await expect(page.getByRole('heading', { name: 'Recruitment & Talent' })).toBeVisible();

    // 5. Solutions 4-role selector
    await expect(
      page.getByRole('heading', { name: 'Designed Around the People Who Run Your Business.' }),
    ).toBeVisible();
    await page.getByRole('tab', { name: /For Finance Teams/i }).click();
    await expect(page.getByText('Role: Finance')).toBeVisible();

    // 6. Pricing selection -> pre-selects Contact subject
    await expect(page.getByRole('heading', { name: 'Simple, Transparent Pricing.' })).toBeVisible();
    await expect(page.getByText('Contact Sales').first()).toBeVisible();
    await page.getByRole('button', { name: 'Enquire for Professional' }).click();
    await expect(page.locator('#contact-subject')).toHaveValue('PRICING_PROFESSIONAL');

    // 7. FAQ accordion
    await expect(page.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeVisible();
    const secondFaqBtn = page.getByRole('button', { name: 'Who can use WorkforceOS?' });
    await expect(secondFaqBtn).toHaveAttribute('aria-expanded', 'false');
    await secondFaqBtn.click();
    await expect(secondFaqBtn).toHaveAttribute('aria-expanded', 'true');

    // 8. Contact form validation & live backend submission (waits >600ms dwell time)
    await page.getByTestId('contact-submit-btn').click();
    await expect(page.getByText('Please enter your full name')).toBeVisible();

    await page.locator('#contact-name').fill('Ananya Deshmukh');
    await page.locator('#contact-email').fill('ananya.deshmukh@example.in');
    await page.locator('#contact-company').fill('Surya Manufacturing Pvt Ltd');
    await page.locator('#contact-message').fill('We are evaluating WorkforceOS for 180 employees across attendance and payroll.');
    await page.waitForTimeout(800);
    await page.getByTestId('contact-submit-btn').click();

    await expect(page.getByTestId('contact-success-state')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Reference: ENQ-\d{8}-[A-F0-9]{6}/)).toBeVisible();

    // 9. Footer links & copyright year
    const year = String(new Date().getFullYear());
    await expect(page.locator('footer')).toContainText(`© ${year} WorkforceOS. All rights reserved.`);

    // 10. Dedicated public routes & SEO sitemap/robots
    for (const route of ['/about', '/features', '/pricing', '/contact']) {
      const resp = await page.goto(route);
      expect(resp?.status()).toBe(200);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
      expect(overflow, `Overflow detected on ${route}`).toBe(true);
    }

    const sitemapResp = await request.get('/sitemap.xml');
    expect(sitemapResp.status()).toBe(200);
    expect(await sitemapResp.text()).toContain('/features');

    const robotsResp = await request.get('/robots.txt');
    expect(robotsResp.status()).toBe(200);
    expect(await robotsResp.text()).toContain('Disallow: /dashboard');

    // 11. Mobile responsiveness at 320px and 768px
    for (const width of [320, 768]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      const noOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
      expect(noOverflow, `Mobile overflow detected at ${width}px`).toBe(true);
    }

    // 12. Homepage Sign In connects directly to live login & role-based workspace
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.context().clearCookies();
    await page.goto('/');
    await page.locator('header').getByRole('link', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.locator('#email').fill('hr.admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard\?workspace=hr/);
    await expect(page.getByText('HR Administration Dashboard')).toBeVisible();

    await page.goto('/login');
    await expect(page.getByTestId('active-session-banner')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
