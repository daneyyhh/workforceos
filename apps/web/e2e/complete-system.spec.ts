import { expect, test } from '@playwright/test';

test.describe('WorkforceOS Complete Live System E2E Flows', () => {
  test('HR Admin creates a client and project, reloads browser, and verifies persistence + XLSX report', async ({
    page,
  }) => {
    const uniqueClient = `Zenith Biotech ${Date.now()}`;

    await page.goto('/login');
    await page.locator('#email').fill('admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Navigate to isolated Clients module
    await page.goto('/clients');
    await expect(page.getByRole('heading', { name: 'Client Management' })).toBeVisible();

    await page.getByRole('button', { name: 'Register client' }).click();
    await page.getByPlaceholder('Acme Enterprise Solutions Pvt. Ltd.').fill(uniqueClient);
    await page.getByPlaceholder('Rajesh Mehta').fill('Anand Deshmukh');
    await page.getByPlaceholder('billing@acme.in').fill(`ops.${Date.now()}@zenithbio.in`);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/clients') && res.request().method() === 'POST'),
      page.getByRole('button', { name: 'Create client' }).click(),
    ]);

    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('table').getByText(uniqueClient)).toBeVisible();

    // Reload browser and confirm PostgreSQL persistence
    await page.reload();
    await expect(page.getByRole('table').getByText(uniqueClient)).toBeVisible();

    // Verify Reports page includes Clients report & Excel (.xlsx) button
    await page.goto('/reports');
    await expect(page.getByRole('button', { name: /Excel \(\.xlsx\)/i })).toBeVisible();
  });

  test('Finance and Employee roles render dedicated live dashboard metrics cleanly', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#email').fill('finance@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Finance & Payroll Dashboard')).toBeVisible();
    await expect(page.getByText('Active client retainers')).toBeVisible();

    // Sign out cleanly and check Employee dashboard
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login/);

    await page.locator('#email').fill('employee@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Employee Self-Service Workspace')).toBeVisible();
    await expect(page.getByText('My Self-Service Snapshot')).toBeVisible();
    await expect(page.getByText('Available Leave Balances')).toBeVisible();
  });

  test('Default HR Admin account renders consistently as Reuben across dashboard, sidebar, profile, users, audit logs, and account settings', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.locator('#email').fill('hr.admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 1. Dashboard welcome + Sidebar profile + Header account menu
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Reuben/i })).toBeVisible();
    await expect(page.locator('aside').getByText('Reuben', { exact: true })).toBeVisible();
    await expect(page.locator('aside').getByText('HR Admin', { exact: true })).toBeVisible();

    // 2. User profile (/my-profile -> /employees/[id])
    await page.goto('/my-profile');
    await expect(page).toHaveURL(/\/employees\//);
    await expect(page.getByRole('heading', { name: 'Reuben', exact: true })).toBeVisible();
    await expect(page.getByText('Full Administrative Access')).toBeVisible();

    // 3. User management
    await page.goto('/settings/users');
    await expect(page.getByText('Reuben (WOS-0002)')).toBeVisible();

    // 4. Audit logs
    await page.goto('/settings/audit-logs');
    await expect(page.locator('table').getByText(/Reuben \(HR Admin\)/).first()).toBeVisible();

    // 5. Account settings (/settings & /change-password)
    await page.goto('/settings');
    await expect(page.locator('main').getByText('Reuben', { exact: true })).toBeVisible();
    await expect(page.locator('main').getByText('Full Administrative Access')).toBeVisible();

    await page.goto('/change-password');
    await expect(page.locator('main').getByText('Reuben', { exact: true })).toBeVisible();
    await expect(page.locator('main').getByText('Full Administrative Access')).toBeVisible();

    // 6. Logout from dashboard, re-login, and reload persistence check
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.locator('#email').fill('hr.admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.reload();
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening), Reuben/i })).toBeVisible();
  });
});
