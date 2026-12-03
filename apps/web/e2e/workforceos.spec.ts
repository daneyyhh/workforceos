import { expect, test } from '@playwright/test';

test.describe('WorkforceOS E2E Browser Flows', () => {
  test('Super Admin logs in and navigates across core WorkforceOS modules without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    await page.locator('#email').fill('admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText('Total employees')).toBeVisible();

    await page.goto('/employees');
    await expect(page.locator('main').getByText('Arjun Mehta')).toBeVisible();

    await page.goto('/organization');
    await expect(page.getByRole('heading', { name: 'Organization & Hierarchy' })).toBeVisible();

    await page.goto('/attendance');
    await expect(page.getByRole('heading', { name: 'Attendance', exact: true })).toBeVisible();

    await page.goto('/shifts');
    await expect(page.getByRole('heading', { name: 'Shifts' })).toBeVisible();

    await page.goto('/leave');
    await expect(page.getByRole('heading', { name: 'Leave Requests & Balances' })).toBeVisible();

    await page.goto('/payroll');
    await expect(page.getByRole('heading', { name: 'Payroll Runs' })).toBeVisible();

    await page.goto('/recruitment');
    await expect(page.getByRole('heading', { name: 'Job Openings' })).toBeVisible();

    await page.goto('/onboarding');
    await expect(page.getByRole('heading', { name: 'Onboarding & Probation' })).toBeVisible();

    await page.goto('/offboarding');
    await expect(page.getByRole('heading', { name: 'Offboarding & Full and Final' })).toBeVisible();

    await page.goto('/performance');
    await expect(page.getByRole('heading', { name: 'Appraisal Cycles & Scales' })).toBeVisible();

    await page.goto('/assets');
    await expect(page.getByRole('heading', { name: 'Asset Inventory' })).toBeVisible();

    await page.goto('/documents');
    await expect(page.getByRole('heading', { name: 'Document Management' })).toBeVisible();

    await page.goto('/reports');
    await expect(page.getByText('Employee Headcount by Department')).toBeVisible();

    await page.goto('/settings/roles');
    await expect(page.getByRole('heading', { name: 'Roles & Permissions' })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('Employee role receives self-service navigation without admin RBAC controls', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#email').fill('employee@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('link', { name: 'Roles & Permissions' })).toHaveCount(0);

    await page.goto('/my-leave');
    await expect(page.getByRole('heading', { name: 'Leave Requests & Balances' })).toBeVisible();

    await page.goto('/my-assets');
    await expect(page.getByRole('heading', { name: 'My Assigned Assets' })).toBeVisible();
  });
});
