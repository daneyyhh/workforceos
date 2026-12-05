import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly databaseUrl =
    process.env.WORKFORCEOS_DATABASE_URL || process.env.DATABASE_URL;

  constructor() {
    const databaseUrl = process.env.WORKFORCEOS_DATABASE_URL || process.env.DATABASE_URL;
    super({
      ...(databaseUrl ? { datasourceUrl: databaseUrl } : {}),
      log:
        process.env.NODE_ENV === 'development'
          ? [{ emit: 'event', level: 'warn' }, { emit: 'event', level: 'error' }]
          : [{ emit: 'event', level: 'error' }],
    });
  }

  async onModuleInit(): Promise<void> {
    if (!this.databaseUrl) {
      this.logger.warn(
        'Database URL is not configured; database-backed endpoints will remain unavailable until provisioned.',
      );
      return;
    }
    if (process.env.VERCEL) {
      this.logger.log('Serverless runtime detected; Prisma will connect lazily on first query.');
      return;
    }
    await this.$connect();
    this.logger.log('Database connection established');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
