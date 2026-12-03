import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { EmploymentStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from './notifications.service';

function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function daysUntilAnnual(dateOfBirth: Date, today: Date): number {
  const next = new Date(Date.UTC(today.getUTCFullYear(), dateOfBirth.getUTCMonth(), dateOfBirth.getUTCDate()));
  if (next < today) next.setUTCFullYear(next.getUTCFullYear() + 1);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

@Injectable()
export class NotificationScheduler {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('0 8 * * *', { timeZone: 'Asia/Kolkata' })
  async dailyReminders(): Promise<void> {
    await this.sendBirthdayAndAnniversaryReminders();
    await this.sendProbationReminders();
    await this.sendDocumentExpiryReminders();
  }

  @Cron('0 10 * * 1-5', { timeZone: 'Asia/Kolkata' })
  async attendanceReminder(): Promise<void> {
    const today = startOfUtcDay(new Date());
    const active = await this.prisma.employee.findMany({
      where: {
        deletedAt: null,
        employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION] },
        userId: { not: null },
      },
      select: { id: true, userId: true, firstName: true },
    });
    const checkedIn = await this.prisma.attendanceRecord.findMany({
      where: { attendanceDate: today, checkInAt: { not: null } },
      select: { employeeId: true },
    });
    const present = new Set(checkedIn.map((r) => r.employeeId));
    for (const employee of active) {
      if (!employee.userId || present.has(employee.id)) continue;
      await this.notifications.notify({
        userId: employee.userId,
        category: 'ATTENDANCE',
        title: 'Attendance check-in reminder',
        message: `Hi ${employee.firstName}, you have not checked in today. Please mark your attendance.`,
        actionUrl: '/my-attendance',
        dedupeKey: `attendance-reminder:${dayKey()}:${employee.id}`,
        email: false,
      });
    }
  }

  private async sendBirthdayAndAnniversaryReminders(): Promise<void> {
    const today = startOfUtcDay(new Date());
    const employees = await this.prisma.employee.findMany({
      where: { deletedAt: null, employmentStatus: { not: EmploymentStatus.INACTIVE } },
      select: {
        id: true,
        userId: true,
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        joiningDate: true,
      },
    });

    for (const emp of employees) {
      if (!emp.userId) continue;
      if (emp.dateOfBirth && daysUntilAnnual(emp.dateOfBirth, today) === 0) {
        await this.notifications.notify({
          userId: emp.userId,
          category: 'CELEBRATION',
          title: 'Happy birthday!',
          message: `Wishing you a very happy birthday, ${emp.firstName}. Have a wonderful year ahead.`,
          actionUrl: '/my-profile',
          dedupeKey: `birthday:${dayKey()}:${emp.id}`,
          email: false,
        });
      }
      const years = today.getUTCFullYear() - emp.joiningDate.getUTCFullYear();
      if (years > 0 && daysUntilAnnual(emp.joiningDate, today) === 0) {
        await this.notifications.notify({
          userId: emp.userId,
          category: 'CELEBRATION',
          title: `${years} year work anniversary`,
          message: `Congratulations on completing ${years} year${years === 1 ? '' : 's'} at the company, ${emp.firstName}.`,
          actionUrl: '/my-profile',
          dedupeKey: `anniversary:${dayKey()}:${emp.id}`,
          email: false,
        });
      }
    }
  }

  private async sendProbationReminders(): Promise<void> {
    const today = startOfUtcDay(new Date());
    const threshold = new Date(today);
    threshold.setUTCDate(threshold.getUTCDate() + 7);

    const due = await this.prisma.onboardingProcess.findMany({
      where: {
        status: { in: ['IN_PROGRESS'] },
        probationEndDate: { gte: today, lte: threshold },
      },
      include: { employee: { select: { id: true, firstName: true, lastName: true, userId: true } } },
    });

    const hrUsers = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        userRole: { is: { role: { code: 'HR_ADMIN' } } },
      },
      select: { id: true },
    });

    for (const proc of due) {
      for (const hr of hrUsers) {
        await this.notifications.notify({
          userId: hr.id,
          category: 'LIFECYCLE',
          title: 'Probation review due',
          message: `${proc.employee.firstName} ${proc.employee.lastName}'s probation ends on ${proc.probationEndDate?.toISOString().slice(0, 10)}.`,
          actionUrl: '/onboarding',
          dedupeKey: `probation:${dayKey()}:${proc.id}:${hr.id}`,
          email: false,
        });
      }
    }
  }

  private async sendDocumentExpiryReminders(): Promise<void> {
    const today = startOfUtcDay(new Date());
    const threshold = new Date(today);
    threshold.setUTCDate(threshold.getUTCDate() + 30);

    const docs = await this.prisma.employeeDocument.findMany({
      where: { deletedAt: null, expiryDate: { gte: today, lte: threshold } },
      include: { employee: { select: { firstName: true, lastName: true, userId: true } } },
    });

    for (const doc of docs) {
      const userId = doc.employee?.userId;
      if (!userId) continue;
      await this.notifications.notify({
        userId,
        category: 'DOCUMENT',
        title: 'Document expiring soon',
        message: `${doc.title} expires on ${doc.expiryDate?.toISOString().slice(0, 10)}. Please upload a renewed copy.`,
        actionUrl: '/my-documents',
        dedupeKey: `document-expiry:${dayKey()}:${doc.id}`,
        email: false,
      });
    }
  }
}
