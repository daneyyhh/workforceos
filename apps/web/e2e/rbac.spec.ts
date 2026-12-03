import { expect, test } from '@playwright/test';

async function login(page: import('@playwright/test').Page, email: string) {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('Workforce@123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test.describe('WorkforceOS Four-Role RBAC UI & Navigation Guards', () => {
  test('login page presents exact four predefined demo role accounts', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'HR Admin' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Finance' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Manager' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Employee' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Super Admin' })).toHaveCount(0);
  });

  test('Finance sees Payroll navigation without Recruitment/Assets/Users and blocks unauthorized direct URLs', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await login(page, 'finance@workforceos.in');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });

    await expect(nav.getByRole('link', { name: 'Payroll Runs', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Salary Structures', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Job Openings', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Assets', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'My Assets', exact: true })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Users', exact: true })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Roles & Permissions', exact: true })).toHaveCount(0);

    await page.goto('/payroll');
    await expect(page.getByRole('heading', { name: 'Payroll Runs' })).toBeVisible();

    for (const blocked of ['/recruitment', '/assets', '/performance', '/settings/users', '/settings/roles']) {
      await page.goto(blocked);
      await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test('Manager sees team controls without Payroll or Users and blocks restricted URLs', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await login(page, 'manager@workforceos.in');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });

    await expect(nav.getByRole('link', { name: 'Employees' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Manager Portal' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Payroll Runs' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Offers' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);

    for (const blocked of ['/payroll', '/payroll/structures', '/recruitment/offers', '/settings/users', '/settings/audit-logs']) {
      await page.goto(blocked);
      await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test('Employee sees self-service portal only and blocks admin/company URLs directly', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await login(page, 'employee@workforceos.in');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });

    await expect(nav.getByRole('link', { name: 'My Payslips' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'My Attendance' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Employees' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Payroll Runs' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Reports' })).toHaveCount(0);

    for (const blocked of ['/employees', '/payroll', '/reports', '/settings/users', '/settings/company']) {
      await page.goto(blocked);
      await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
    }

    expect(errors).toEqual([]);
  });

  test('HR Admin sees fixed 4 roles and single-role User Accounts management UI', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await login(page, 'hr.admin@workforceos.in');

    await page.goto('/settings/roles');
    await expect(page.getByRole('heading', { name: 'Roles & Permissions' })).toBeVisible();
    await expect(page.getByRole('button', { name: /New role/i })).toHaveCount(0);
    await expect(page.getByText('HR_ADMIN', { exact: true })).toBeVisible();
    await expect(page.getByText('FINANCE', { exact: true })).toBeVisible();
    await expect(page.getByText('MANAGER', { exact: true })).toBeVisible();
    await expect(page.getByText('EMPLOYEE', { exact: true })).toBeVisible();

    await page.goto('/settings/users');
    await expect(page.getByRole('heading', { name: 'User Accounts' })).toBeVisible();
    await expect(page.getByText('finance@workforceos.in')).toBeVisible();

    expect(errors).toEqual([]);
  });
});
