import { expect, test } from '@playwright/test';

test.describe('WorkforceOS Legal & Privacy Foundation Browser E2E', () => {
  test('blocks non-essential cookies prior to consent, supports Customize/Accept/Withdraw, and exposes all Legal docs publicly', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await context.clearCookies();
    await page.goto('/login');

    // Banner appears and blocks non-essential categories strictly before consent
    const banner = page.getByTestId('cookie-consent-banner');
    await expect(banner).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-cookie-analytics', 'blocked');
    await expect(page.locator('html')).toHaveAttribute('data-cookie-functional', 'blocked');

    const cookiesBeforeConsent = await context.cookies();
    expect(cookiesBeforeConsent.some((c) => c.name === 'wos_analytics_optin')).toBe(false);

    // Customize Preferences -> opt into Functional ONLY
    await page.getByTestId('cookie-customize-btn').click();
    await expect(page.getByTestId('cookie-preferences-modal')).toBeVisible();
    await page.getByTestId('cookie-toggle-functional').check();
    await page.getByTestId('cookie-save-custom-btn').click();

    await expect(banner).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-cookie-functional', 'active');
    await expect(page.locator('html')).toHaveAttribute('data-cookie-analytics', 'blocked');

    // Reload and verify persistence
    await page.reload();
    await expect(banner).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('data-cookie-functional', 'active');

    // Navigate from Login footer into Privacy Policy & test version history
    await page.getByRole('link', { name: 'Privacy Policy' }).first().click();
    await expect(page).toHaveURL(/\/legal\/privacy/);
    await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
    await page.getByRole('button', { name: 'View v1.0' }).click();
    await expect(page.getByText('Viewing archived version v1.0')).toBeVisible();
    await page.getByRole('button', { name: /View Current v2\.0/i }).click();

    // Visit Cookie Policy and withdraw optional consent
    await page.goto('/legal/cookies');
    await expect(page.getByRole('heading', { name: 'Cookie Policy' })).toBeVisible();
    await expect(page.getByRole('cell', { name: /wos_access_token/ })).toBeVisible();
    await page.getByTestId('policy-withdraw-cookie-consent-btn').click();
    await expect(page.locator('html')).toHaveAttribute('data-cookie-functional', 'blocked');
    await expect(page.locator('html')).toHaveAttribute('data-cookie-analytics', 'blocked');

    // Check Terms, Employee Notice, DPA, and Retention pages cleanly
    await page.goto('/legal/terms');
    await expect(page.getByRole('heading', { name: 'Terms & Conditions' })).toBeVisible();
    await page.goto('/legal/employee-privacy');
    await expect(page.getByRole('heading', { name: 'Employee Privacy Notice' })).toBeVisible();
    await page.goto('/legal/dpa');
    await expect(page.getByRole('heading', { name: 'Data Processing Agreement (DPA)' })).toBeVisible();
    await page.goto('/legal/retention');
    await expect(page.getByRole('heading', { name: 'Data Retention Policy' })).toBeVisible();
    await expect(page.getByText('Payroll, Payslips, TDS, EPF & ESIC Registers')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Employee accepts policy consent, submits Data Access Request, and HR Admin (Reuben) fulfills JSON export', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/login');
    await page.locator('#email').fill('employee@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Dismiss cookie banner cleanly if shown
    const rejectBtn = page.getByTestId('cookie-reject-btn');
    if (await rejectBtn.isVisible().catch(() => false)) {
      await rejectBtn.click();
    }

    // Open Privacy Requests via authenticated footer / nav
    await page.getByRole('link', { name: 'Privacy Requests' }).first().click();
    await expect(page).toHaveURL(/\/legal\/requests/);
    await expect(
      page.getByRole('heading', { name: 'Consent Management & Data Subject Requests' }),
    ).toBeVisible();

    // Accept Privacy Policy v2.0 if currently pending/withdrawn
    const acceptPrivacyBtn = page.getByTestId('accept-consent-privacy');
    if (await acceptPrivacyBtn.isVisible().catch(() => false)) {
      await acceptPrivacyBtn.click();
    }

    // Submit a unique Data Access Request
    const uniqueText = `Browser E2E Access Export ${Date.now()} - please export all personal HR records.`;
    await page.getByTestId('open-dsr-modal-btn').click();
    await page.getByTestId('dsr-description-input').fill(uniqueText);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/legal/requests') && res.request().method() === 'POST'),
      page.getByTestId('submit-dsr-btn').click(),
    ]);
    await expect(page.getByText(uniqueText)).toBeVisible();

    // Sign out as Employee & sign in as HR Admin (Reuben)
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login/);

    await page.locator('#email').fill('hr.admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/legal/requests');
    await expect(page.getByText('HR Admin Review Access Enabled')).toBeVisible();

    const row = page.locator('tr', { hasText: uniqueText });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Review' }).click();
    await expect(page.getByTestId('review-dsr-dialog')).toBeVisible();
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/review') && res.request().method() === 'POST'),
      page.getByTestId('confirm-dsr-review-btn').click(),
    ]);

    // Verify Completed + Inspect & Export JSON actions appear
    await expect(row.getByRole('button', { name: 'Export JSON' })).toBeVisible();
    await row.getByRole('button', { name: 'Inspect' }).click();
    await expect(page.getByText('"employee@workforceos.in"')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
