import { execFileSync } from 'child_process';
import path from 'path';
import { expect, test } from '@playwright/test';

const INACTIVE_EMAIL = `inactive.auth.${Date.now()}@workforceos.in`;

test.describe('WorkforceOS Enterprise Login Experience', () => {
  test.beforeAll(() => {
    const apiDir = path.resolve(__dirname, '../../api');
    const setupScript = `
      const { PrismaClient } = require('@prisma/client');
      const bcrypt = require('bcryptjs');
      const p = new PrismaClient();
      (async () => {
        const empRole = await p.role.findUniqueOrThrow({ where: { code: 'EMPLOYEE' } });
        const hash = await bcrypt.hash('Workforce@123', 6);
        await p.user.upsert({
          where: { email: ${JSON.stringify(INACTIVE_EMAIL)} },
          update: { status: 'INACTIVE', passwordHash: hash },
          create: {
            email: ${JSON.stringify(INACTIVE_EMAIL)},
            passwordHash: hash,
            status: 'INACTIVE',
            userRole: { create: { roleId: empRole.id } },
          },
        });
        await p.$disconnect();
      })().catch((e) => { console.error(e); process.exit(1); });
    `;
    execFileSync(process.execPath, ['-e', setupScript], { cwd: apiDir, stdio: 'pipe' });
  });

  test.afterAll(() => {
    try {
      const apiDir = path.resolve(__dirname, '../../api');
      const cleanupScript = `
        const { PrismaClient } = require('@prisma/client');
        const p = new PrismaClient();
        (async () => {
          await p.user.deleteMany({ where: { email: ${JSON.stringify(INACTIVE_EMAIL)} } });
          await p.$disconnect();
        })().catch((e) => { console.error(e); process.exit(1); });
      `;
      execFileSync(process.execPath, ['-e', cleanupScript], { cwd: apiDir, stdio: 'pipe' });
    } catch {
      // Non-fatal cleanup
    }
  });

  test('renders official branding, validates inputs, toggles password visibility, and prevents invalid credentials & API errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');

    // 1. Official Logo & Enterprise Messaging
    const logo = page.locator('aside img[alt="WorkforceOS logo"]');
    await expect(logo).toBeVisible();
    const logoOk = await logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0);
    expect(logoOk).toBe(true);

    await expect(page.getByText('People management, made effortless.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await expect(page.getByText('Sign in to access your WorkforceOS workspace.')).toBeVisible();

    // 2. Empty form validation
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Work email is required')).toBeVisible();
    await expect(page.getByText('Password is required')).toBeVisible();

    // 3. Invalid email format
    await page.locator('#email').fill('invalid-email');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Enter a valid work email address')).toBeVisible();

    // 4. Password visibility toggle
    const pwdInput = page.locator('#password');
    await expect(pwdInput).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(pwdInput).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(pwdInput).toHaveAttribute('type', 'password');

    // 5. Invalid credentials feedback (real backend 401)
    await page.locator('#email').fill('unknown.e2e@workforceos.in');
    await page.locator('#password').fill('WrongPass@999');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('main [role="alert"]').first()).toContainText('Invalid credentials');

    // 6. Inactive account error feedback (real backend 403)
    await page.locator('#email').fill(INACTIVE_EMAIL);
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('main [role="alert"]').first()).toContainText('Account unavailable');

    // 7. Temporary API failure & Loading state verification
    await page.route('**/api/v1/auth/login', async (route) => {
      await new Promise((r) => setTimeout(r, 350));
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: { message: 'Service temporarily unavailable' } }),
      });
    });

    await page.locator('#email').fill('employee@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('button', { name: /Signing in/i })).toBeDisabled();
    await expect(page.locator('main [role="alert"]').first()).toContainText('Temporary service interruption');
    await page.unroute('**/api/v1/auth/login');

    expect(pageErrors).toEqual([]);
  });

  test('supports Remember Me, keyboard navigation, and role-based redirection across all four roles', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const expectations = [
      { email: 'hr.admin@workforceos.in', urlPart: 'workspace=hr', eyebrow: 'HR Administration Dashboard' },
      { email: 'finance@workforceos.in', urlPart: 'workspace=finance', eyebrow: 'Finance & Payroll Dashboard' },
      { email: 'manager@workforceos.in', urlPart: 'workspace=manager', eyebrow: 'Manager Team Dashboard' },
      { email: 'employee@workforceos.in', urlPart: 'workspace=self-service', eyebrow: 'Employee Self-Service Workspace' },
    ];

    for (const item of expectations) {
      await page.context().clearCookies();
      await page.goto('/login');
      await page.locator('#email').focus();
      await page.keyboard.type(item.email);
      await page.keyboard.press('Tab');
      await page.keyboard.type('Workforce@123');

      if (item.email === 'employee@workforceos.in') {
        const remember = page.getByLabel('Remember me');
        await remember.uncheck();
        await expect(remember).not.toBeChecked();
        // Verify password is NEVER persisted in localStorage
        const storageDump = await page.evaluate(() => JSON.stringify(window.localStorage));
        expect(storageDump).not.toContain('Workforce@123');
        await page.locator('#password').focus();
      }

      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(new RegExp(`/dashboard\\?${item.urlPart}`));
      await expect(page.getByText(item.eyebrow)).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
  });

  test('supports Forgot Password, Reset Password, and Account Access Error screens', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
    await expect(page.getByText('Enter your work email address to receive password recovery instructions.')).toBeVisible();

    await page.locator('#email').fill('nonexistent.user@workforceos.in');
    await page.getByRole('button', { name: 'Send recovery link' }).click();
    await expect(page.getByText('Recovery instructions requested')).toBeVisible();
    await expect(page.getByText(/If an active WorkforceOS account/)).toBeVisible();

    await page.goto('/reset-password');
    await expect(page.getByRole('heading', { name: 'Set new password' })).toBeVisible();
    await expect(page.getByText('Invalid or incomplete recovery link')).toBeVisible();

    await page.goto('/login?reason=expired');
    await expect(page.locator('main [role="alert"]').first()).toContainText('Your session expired');

    await page.goto('/auth-error?type=deactivated');
    await expect(page.getByRole('heading', { name: 'Account deactivated' })).toBeVisible();
  });

  test('maintains clean layout with zero horizontal overflow across desktop, tablet, and mobile viewports', async ({ page }) => {
    const viewports = [
      { width: 1440, height: 900, expectDesktopPanel: true },
      { width: 1280, height: 800, expectDesktopPanel: true },
      { width: 1024, height: 768, expectDesktopPanel: true },
      { width: 768, height: 1024, expectDesktopPanel: true },
      { width: 390, height: 844, expectDesktopPanel: false },
      { width: 360, height: 800, expectDesktopPanel: false },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/login');
      await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);

      const aside = page.locator('aside');
      if (vp.expectDesktopPanel) {
        await expect(aside).toBeVisible();
      } else {
        await expect(aside).toBeHidden();
        await expect(page.locator('img[alt="WorkforceOS logo"]').last()).toBeVisible();
      }
    }
  });

  test('preserves intended destinations, blocks open redirects & query RBAC bypasses, and clears sessions on sign out', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.context().clearCookies();

    // 1. Unauthenticated protected deep-link preserves path + query params
    await page.goto('/payroll/runs?period=current');
    await expect(page).toHaveURL(/\/login\?next=%2Fpayroll%2Fruns%3Fperiod%3Dcurrent/);

    await page.locator('#email').fill('finance@workforceos.in');
    await page.locator('#password').fill('Workforce@123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/payroll\/runs\?period=current/);

    // 2. Logout revokes session and protects workspace routes again
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);

    // 3. Reject open redirects & unauthorized query-string bypass attempts
    for (const maliciousNext of [
      '//evil.example.com',
      '/\\evil.example.com',
      'https://evil.example.com/phish',
      '/employees?bypass=1',
    ]) {
      await page.context().clearCookies();
      await page.goto(`/login?next=${encodeURIComponent(maliciousNext)}`);
      await page.locator('#email').fill('employee@workforceos.in');
      await page.locator('#password').fill('Workforce@123');
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page).toHaveURL(/\/dashboard\?workspace=self-service/);
    }
  });
});
