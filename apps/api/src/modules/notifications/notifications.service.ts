import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MailService } from '../../common/mail/mail.service';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { AuthUserContext } from '../../common/security/rbac';
import type { NotificationQueryDto, UpdateNotificationPreferenceDto } from './notifications.dto';

export interface NotifyInput {
  userId: string;
  category: string;
  title: string;
  message: string;
  actionUrl?: string;
  dedupeKey?: string;
  email?: boolean;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private redis: IORedis | null = null;
  private readonly queueMode = process.env.QUEUE_MODE || 'sync';

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  onModuleInit(): void {
    if (this.queueMode !== 'bullmq') return;
    try {
      const connection = new IORedis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
        password: process.env.REDIS_PASSWORD || undefined,
        maxRetriesPerRequest: null,
      });
      this.redis = connection;
      this.queue = new Queue('workforceos-notifications', { connection });
      this.worker = new Worker(
        'workforceos-notifications',
        async (job) => {
          await this.deliverEmail(job.data.notificationId as string);
        },
        { connection, concurrency: 5 },
      );
      this.worker.on('failed', (job, err) => {
        this.logger.error(`Notification job ${job?.id ?? 'unknown'} failed: ${err.message}`);
      });
    } catch (err) {
      this.logger.warn(`BullMQ unavailable, falling back to synchronous delivery: ${String(err)}`);
      this.queue = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    this.redis?.disconnect();
  }

  /**
   * Creates an in-app notification and optionally delivers an email.
   * A dedupeKey makes delivery idempotent.
   */
  async notify(input: NotifyInput): Promise<void> {
    const pref = await this.prisma.notificationPreference.findUnique({
      where: { userId: input.userId },
    });
    if (pref && !pref.inAppEnabled && !pref.emailEnabled) return;

    if (input.dedupeKey) {
      const existing = await this.prisma.notification.findUnique({
        where: { dedupeKey: input.dedupeKey },
      });
      if (existing) return;
    }

    if (!pref || pref.inAppEnabled) {
      await this.prisma.notification.create({
        data: {
          userId: input.userId,
          channel: NotificationChannel.IN_APP,
          category: input.category,
          title: input.title,
          message: input.message,
          actionUrl: input.actionUrl ?? null,
          dedupeKey: input.dedupeKey ?? null,
          status: NotificationStatus.SENT,
          sentAt: new Date(),
        },
      });
    }

    const shouldEmail = input.email !== false && (!pref || pref.emailEnabled);
    if (!shouldEmail) return;

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { email: true },
    });
    if (!user) return;

    const emailRow = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        channel: NotificationChannel.EMAIL,
        category: input.category,
        title: input.title,
        message: input.message,
        actionUrl: input.actionUrl ?? null,
        dedupeKey: input.dedupeKey ? `${input.dedupeKey}:email` : null,
        status: NotificationStatus.PENDING,
      },
    });

    if (this.queue) {
      await this.queue.add(
        'email',
        { notificationId: emailRow.id },
        { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 100 },
      );
    } else {
      await this.deliverEmail(emailRow.id).catch((err) => {
        this.logger.warn(`Immediate email delivery failed: ${String(err)}`);
      });
    }
  }

  private async deliverEmail(notificationId: string): Promise<void> {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      include: { user: { select: { email: true } } },
    });
    if (!notification || notification.channel !== NotificationChannel.EMAIL) return;
    if (notification.status === NotificationStatus.SENT) return;

    try {
      const result = await this.mail.sendEmail({
        to: notification.user.email,
        subject: `[WorkforceOS] ${notification.title}`,
        text: notification.message,
      });
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: result.delivered ? NotificationStatus.SENT : NotificationStatus.PENDING,
          deliveryMode: result.mode,
          providerMessageId: result.messageId ?? null,
          sentAt: result.delivered ? new Date() : null,
          lastError: result.delivered
            ? null
            : 'Simulated local log mode (MAIL_MODE=log; SMTP transport not enabled)',
        },
      });
    } catch (err) {
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.FAILED,
          retryCount: { increment: 1 },
          lastError: err instanceof Error ? err.message.slice(0, 500) : 'Unknown error',
        },
      });
      throw err;
    }
  }

  async list(userId: string, query: NotificationQueryDto) {
    const where: Prisma.NotificationWhereInput = {
      userId,
      channel: NotificationChannel.IN_APP,
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return { data: items, meta: buildPaginationMeta(query.page, query.limit, total) };
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { userId, channel: NotificationChannel.IN_APP, readAt: null },
    });
  }

  async markRead(userId: string, id: string) {
    const existing = await this.prisma.notification.findFirst({ where: { id, userId } });
    if (!existing) throw new NotFoundException('Notification not found');
    return this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
  }

  markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, readAt: null, channel: NotificationChannel.IN_APP },
      data: { readAt: new Date(), status: NotificationStatus.READ },
    });
  }

  getPreferences(userId: string) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  updatePreferences(userId: string, dto: UpdateNotificationPreferenceDto) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      update: dto,
      create: { userId, ...dto },
    });
  }

  async broadcast(
    dto: { userIds: string[]; title: string; message: string; actionUrl?: string },
    actor: AuthUserContext,
  ) {
    if (dto.userIds.length === 0) throw new BadRequestException('At least one recipient is required');
    for (const userId of dto.userIds) {
      await this.notify({
        userId,
        category: 'ANNOUNCEMENT',
        title: dto.title,
        message: dto.message,
        actionUrl: dto.actionUrl,
        dedupeKey: `broadcast:${actor.userId}:${Date.now()}:${userId}`,
      });
    }
    return { delivered: dto.userIds.length };
  }

  async notifyRoleUsers(roleCodes: string[], input: Omit<NotifyInput, 'userId'>): Promise<void> {
    const users = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        userRole: { role: { code: { in: roleCodes } } },
      },
      select: { id: true },
    });
    for (const user of users) {
      await this.notify({
        ...input,
        userId: user.id,
        dedupeKey: input.dedupeKey ? `${input.dedupeKey}:${user.id}` : undefined,
      }).catch((err) => {
        this.logger.warn(`Role notification dispatch failed for ${user.id}: ${String(err)}`);
      });
    }
  }
}
