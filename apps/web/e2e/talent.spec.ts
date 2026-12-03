import { execFileSync } from 'child_process';
import path from 'path';
import { expect, test } from '@playwright/test';

async function selectRadixOption(page: import('@playwright/test').Page, dialog: import('@playwright/test').Locator, labelText: string, optionText: string | RegExp) {
  const trigger = dialog.locator(`label:has-text("${labelText}")`).locator('..').locator('button[role="combobox"]');
  await trigger.click();
  await page.getByRole('option', { name: optionText }).first().click();
}

test.describe('WorkforceOS Talent Management E2E Flows', () => {
  const ts = Date.now();
  const jobCode = `JOB-PW-${ts}`;
  const jobTitle = `Playwright Architect ${ts}`;
  const candFirst = 'Kavita';
  const candLast = `Desai${ts}`;
  const candEmail = `kavita.desai.${ts}@example.in`;

  test.afterAll(() => {
    // Remove synthetic Playwright test records so demo data remains clean
    try {
      const apiDir = path.resolve(__dirname, '../../api');
      const cleanupScript = `
        const { PrismaClient } = require('@prisma/client');
        const p = new PrismaClient();
        (async () => {
          const cand = await p.candidate.findUnique({ where: { email: ${JSON.stringify(candEmail)} }, include: { convertedEmployee: true } });
          if (cand && cand.convertedEmployee) {
            const empId = cand.convertedEmployee.id;
            const userId = cand.convertedEmployee.userId;
            await p.onboardingTask.deleteMany({ where: { onboardingProcess: { employeeId: empId } } });
            await p.onboardingProcess.deleteMany({ where: { employeeId: empId } });
            await p.employmentHistory.deleteMany({ where: { employeeId: empId } });
            await p.employeeSalaryAssignment.deleteMany({ where: { employeeId: empId } });
            await p.employeeShiftAssignment.deleteMany({ where: { employeeId: empId } });
            await p.leaveBalance.deleteMany({ where: { employeeId: empId } });
            await p.employee.deleteMany({ where: { id: empId } });
            if (userId) {
              await p.notificationPreference.deleteMany({ where: { userId } });
              await p.userRole.deleteMany({ where: { userId } });
              await p.user.deleteMany({ where: { id: userId } });
            }
          }
          if (cand) await p.candidate.deleteMany({ where: { id: cand.id } });
          await p.jobOpening.deleteMany({ where: { code: ${JSON.stringify(jobCode)} } });
          await p.$disconnect();
        })().catch((e) => { console.error(e); process.exit(1); });
      `;
      execFileSync(process.execPath, ['-e', cleanupScript], { cwd: apiDir, stdio: 'pipe' });
    } catch {
      // Non-fatal if test failed before creating records
    }
  });

  test('executes full UI recruitment lifecycle and verifies persistence across reloads', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // Sign in as HR Admin
    await page.goto('/login');
    await page.locator('#email').fill('hr.admin@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 1. Talent Dashboard
    await page.goto('/talent');
    await expect(page.getByRole('heading', { name: 'Talent Management Dashboard' })).toBeVisible();
    await expect(page.getByText('Conversion rate')).toBeVisible();

    // 2. Create & Edit Job Opening
    await page.goto('/recruitment');
    await expect(page.getByRole('heading', { name: 'Job Openings' })).toBeVisible();
    await page.getByRole('button', { name: /New job opening/i }).click();

    const jobDialog = page.getByRole('dialog');
    await jobDialog.locator('input[placeholder="JOB-2026-002"]').fill(jobCode);
    await jobDialog.locator('input[placeholder="Staff Backend Engineer"]').fill(jobTitle);
    await selectRadixOption(page, jobDialog, 'Department', /Engineering/);
    await selectRadixOption(page, jobDialog, 'Designation', /Senior Software Engineer/);
    const textareas = jobDialog.locator('textarea');
    await textareas.nth(0).fill('Design end-to-end HRMS Talent platform');
    await textareas.nth(1).fill('5+ years TypeScript, NestJS, React, PostgreSQL');
    await jobDialog.getByRole('button', { name: /Create job opening/i }).click();
    await expect(jobDialog).toBeHidden({ timeout: 10000 });

    await expect(page.getByText(jobTitle)).toBeVisible();
    await page.reload();
    await expect(page.getByText(jobTitle)).toBeVisible();

    await page.getByRole('button', { name: `Edit ${jobTitle}` }).click();
    const editJobDialog = page.getByRole('dialog');
    const locInput = editJobDialog.locator('label:has-text("Location")').locator('..').locator('input');
    await locInput.fill('Hyderabad Hub');
    await editJobDialog.getByRole('button', { name: /Save changes/i }).click();
    await expect(editJobDialog).toBeHidden({ timeout: 10000 });
    await page.reload();
    await expect(page.getByText(/Hyderabad Hub/)).toBeVisible();

    // 3 & 4. Register Candidate with PDF Resume
    await page.goto('/recruitment/candidates');
    await expect(page.getByRole('heading', { name: 'Candidates' })).toBeVisible();
    await page.getByRole('button', { name: /Add candidate/i }).click();

    const candDialog = page.getByRole('dialog');
    await selectRadixOption(page, candDialog, 'Job opening', new RegExp(jobCode));
    await candDialog.locator('label:has-text("First name")').locator('..').locator('input').fill(candFirst);
    await candDialog.locator('label:has-text("Last name")').locator('..').locator('input').fill(candLast);
    await candDialog.locator('label:has-text("Email")').locator('..').locator('input').fill(candEmail);
    await candDialog.locator('label:has-text("Phone")').locator('..').locator('input').fill('+91 98222 33445');
    await candDialog.locator('input[type="file"]').setInputFiles({
      name: 'kavita-cv.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%Playwright Resume Test\n'),
    });
    await candDialog.getByRole('button', { name: /Save candidate/i }).click();

    await expect(page.getByText(`${candFirst} ${candLast}`)).toBeVisible();
    await page.reload();
    await expect(page.getByText(`${candFirst} ${candLast}`)).toBeVisible();

    // Verify Candidate Profile page & tabs
    await page.getByRole('link', { name: `${candFirst} ${candLast}`, exact: true }).click();
    await expect(page).toHaveURL(/\/recruitment\/candidates\//);
    await expect(page.getByRole('heading', { name: `${candFirst} ${candLast}` })).toBeVisible();
    await page.getByRole('tab', { name: /Documents/i }).click();
    await expect(page.getByText('kavita-cv.pdf')).toBeVisible();

    // 5. Recruitment Pipeline (Table & Kanban)
    await page.goto('/recruitment/pipeline');
    await expect(page.getByRole('heading', { name: 'Recruitment Pipeline' })).toBeVisible();
    await page.getByRole('button', { name: /^Table$/i }).click();
    const row = page.locator('tr', { hasText: candEmail });
    await row.getByRole('button', { name: /Move Stage/i }).click();
    const stageDialog = page.getByRole('dialog');
    await selectRadixOption(page, stageDialog, 'Target Stage', /SHORTLISTED/i);
    await stageDialog.locator('textarea').fill('Shortlisted via Playwright E2E');
    await stageDialog.getByRole('button', { name: /Update stage/i }).click();
    await page.reload();
    await expect(page.getByText(`${candFirst} ${candLast}`).first()).toBeVisible();

    // 6. Schedule Interview & Submit Feedback
    await page.goto('/recruitment/interviews');
    await expect(page.getByRole('heading', { name: 'Interviews' })).toBeVisible();
    await page.getByRole('button', { name: /Schedule interview/i }).click();

    const ivDialog = page.getByRole('dialog');
    await selectRadixOption(page, ivDialog, 'Candidate', new RegExp(`${candFirst} ${candLast}`));
    await ivDialog.locator('label:has-text("Round name")').locator('..').locator('input').fill(`Design Round ${ts}`);
    await ivDialog.locator('input[type="datetime-local"]').fill('2027-02-15T11:30');
    await ivDialog.locator('label', { hasText: /Siddharth Rao/ }).locator('input[type="checkbox"]').check();
    await ivDialog.getByRole('button', { name: /Schedule interview/i }).click();

    const ivRow = page.locator('tr', { hasText: `Design Round ${ts}` });
    await expect(ivRow).toBeVisible();
    await page.reload();
    await expect(page.locator('tr', { hasText: `Design Round ${ts}` })).toBeVisible();

    await page.locator('tr', { hasText: `Design Round ${ts}` }).getByRole('button', { name: /Feedback/i }).click();
    const fbDialog = page.getByRole('dialog');
    await fbDialog.locator('textarea').fill('Very strong full-stack engineering skills.');
    await fbDialog.getByRole('button', { name: /Submit feedback/i }).click();
    await expect(fbDialog).toBeHidden({ timeout: 10000 });
    await page.reload();
    await expect(page.locator('tr', { hasText: `Design Round ${ts}` }).getByText('Completed')).toBeVisible();

    // 7. Generate Offer, Accept Offer, Convert to Employee
    await page.goto('/recruitment/offers');
    await expect(page.getByRole('heading', { name: 'Offer Management' })).toBeVisible();
    await page.getByRole('button', { name: /Generate offer/i }).click();

    const offerDialog = page.getByRole('dialog');
    await selectRadixOption(page, offerDialog, 'Candidate', new RegExp(`${candFirst} ${candLast}`));
    await offerDialog.locator('label:has-text("Offered Annual CTC")').locator('..').locator('input').fill('2400000');
    await offerDialog.getByRole('button', { name: /Issue & Send Offer/i }).click();

    const offerRow = page.locator('tr', { hasText: candEmail });
    await expect(offerRow).toBeVisible();
    await offerRow.getByRole('button', { name: /^Accept$/i }).click();
    await expect(page.locator('tr', { hasText: candEmail }).getByText('Accepted')).toBeVisible({ timeout: 10000 });
    await page.reload();
    await expect(page.locator('tr', { hasText: candEmail }).getByText('Accepted')).toBeVisible();

    await page.locator('tr', { hasText: candEmail }).getByRole('button', { name: /Convert Hire/i }).click();
    const convDialog = page.getByRole('dialog');
    await convDialog.getByRole('button', { name: /Convert & Start Onboarding/i }).click();
    await expect(convDialog).toBeHidden({ timeout: 15000 });

    await page.goto('/recruitment/candidates');
    await page.reload();
    await expect(page.locator('tr', { hasText: candEmail }).getByText(/WOS-\d{4}/)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('enforces RBAC UI controls across Manager and Employee roles', async ({ page }) => {
    await page.goto('/login');
    await page.locator('#email').fill('manager@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto('/recruitment/candidates');
    await expect(page.getByRole('heading', { name: 'Candidates' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Export CSV/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Add candidate/i })).toHaveCount(0);

    await page.goto('/recruitment/offers');
    await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();

    await page.context().clearCookies();
    await page.goto('/login');
    await page.locator('#email').fill('employee@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(nav.getByRole('link', { name: 'Talent Overview' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Job Openings' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Candidates' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Interviews' })).toHaveCount(0);
  });
});
