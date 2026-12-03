import { execFileSync } from 'child_process';
import path from 'path';
import { expect, test } from '@playwright/test';

test.describe('WorkforceOS V2.0 Advanced Workforce Management UI E2E', () => {
  const ts = Date.now();
  const officeCode = `OFF-PW-${ts}`;
  const officeName = `Playwright Pune Campus ${ts}`;
  const otReason = `Playwright E2E Release Cutover ${ts}`;

  test.afterAll(() => {
    try {
      const apiDir = path.resolve(__dirname, '../../api');
      const cleanupScript = `
        const { PrismaClient } = require('@prisma/client');
        const p = new PrismaClient();
        (async () => {
          await p.officeLocation.deleteMany({ where: { code: ${JSON.stringify(officeCode)} } });
          await p.overtimeRequest.deleteMany({ where: { reason: ${JSON.stringify(otReason)} } });
          await p.$disconnect();
        })().catch((e) => { console.error(e); process.exit(1); });
      `;
      execFileSync(process.execPath, ['-e', cleanupScript], { cwd: apiDir, stdio: 'pipe' });
    } catch {
      // Non-fatal cleanup
    }
  });

  test('navigates V2.0 Workforce Operations, creates Office & Overtime, and verifies reload persistence', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/login');
    await page.locator('#email').fill('hr.admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 1. Workforce Control Dashboard
    await page.goto('/workforce/dashboard');
    await expect(page.getByRole('heading', { name: 'Workforce Operations Dashboard' })).toBeVisible();
    await expect(page.getByText('7-Day Attendance & Mode Trend')).toBeVisible();

    // 2. Locations & Geofences + Reload Persistence
    await page.goto('/attendance/locations');
    await expect(page.getByRole('heading', { name: 'Office Locations & Geofences' })).toBeVisible();
    await expect(page.getByText('HQ-BLR')).toBeVisible();
    await page.getByRole('button', { name: /Add office location/i }).click();
    const locDialog = page.getByRole('dialog');
    await locDialog.locator('input[placeholder="OFF-DEL"]').fill(officeCode);
    await locDialog.locator('input[placeholder="Delhi NCR Hub"]').fill(officeName);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/locations') && res.request().method() === 'POST'),
      locDialog.getByRole('button', { name: /Save office/i }).click(),
    ]);
    await expect(locDialog).toBeHidden();
    await expect(page.getByRole('table').getByText(officeName)).toBeVisible();

    await page.reload();
    await expect(page.getByRole('table').getByText(officeName)).toBeVisible();

    // 3. Biometrics Console
    await page.goto('/attendance/biometrics');
    await expect(page.getByRole('heading', { name: 'Biometric Attendance Integrations' })).toBeVisible();
    await expect(page.getByText('BIO-ZK-BLR-01')).toBeVisible();

    // 4. Anomalies Queue
    await page.goto('/attendance/anomalies');
    await expect(page.getByRole('heading', { name: 'Attendance Anomaly Detection' })).toBeVisible();
    await page.getByRole('button', { name: /Scan missing check-outs/i }).click();

    // 5. Shift Schedule 7-Day Calendar & Swaps & Availability
    await page.goto('/shifts/schedule');
    await expect(page.getByRole('heading', { name: 'Shift Schedule & Staffing Calendar' })).toBeVisible();
    await expect(page.getByRole('tab', { name: '7-Day Roster Matrix' })).toBeVisible();

    await page.goto('/shifts/swaps');
    await expect(page.getByRole('heading', { name: 'Shift Swaps & Replacements' })).toBeVisible();

    await page.goto('/workforce/availability');
    await expect(page.getByRole('heading', { name: 'Workforce Availability & Preferences' })).toBeVisible();

    // 6. Overtime Workflow + Reload Persistence
    await page.goto('/overtime');
    await expect(page.getByRole('heading', { name: 'Overtime Management' })).toBeVisible();
    await page.getByRole('button', { name: /Request overtime/i }).click();
    const otDialog = page.getByRole('dialog');
    await otDialog.locator('textarea').fill(otReason);
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/overtime/requests') && res.request().method() === 'POST'),
      otDialog.getByRole('button', { name: /Submit request/i }).click(),
    ]);
    await expect(otDialog).toBeHidden();
    await expect(page.getByRole('table').getByText(otReason)).toBeVisible();

    await page.reload();
    await expect(page.getByRole('table').getByText(otReason)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('employee self-service /my-attendance shows transparent consent notice and work modes', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/login');
    await page.locator('#email').fill('employee@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/my-attendance');
    await expect(page.getByRole('heading', { name: 'My Attendance & Work Mode' })).toBeVisible();
    await expect(page.getByText('My Recent Attendance (14 Days)')).toBeVisible();
    await expect(page.getByText('My Location Verification Log')).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
