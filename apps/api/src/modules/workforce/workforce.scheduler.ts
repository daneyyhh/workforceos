import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AttendanceAnomalyService } from '../attendance-v2/attendance-anomaly.service';
import { AttendanceV2Service } from '../attendance-v2/attendance-v2.service';

@Injectable()
export class WorkforceScheduler {
  private readonly logger = new Logger(WorkforceScheduler.name);

  constructor(
    private readonly anomalyService: AttendanceAnomalyService,
    private readonly attendanceV2: AttendanceV2Service,
  ) {}

  @Cron('5 22 * * 1-6', { timeZone: 'Asia/Kolkata' })
  async runEveningMissingPunchCheck() {
    try {
      const res = await this.anomalyService.scanOpenAnomalies(3);
      if (res.anomaliesCreated > 0) {
        this.logger.log(`Missing check-out scan flagged ${res.anomaliesCreated} record(s).`);
      }
    } catch (err: any) {
      this.logger.warn(`Evening anomaly scan skipped: ${err?.message}`);
    }
  }

  @Cron('30 2 * * *', { timeZone: 'Asia/Kolkata' })
  async runGeolocationRetentionPurge() {
    try {
      const res = await this.attendanceV2.purgeExpiredGeolocations();
      if (res.anonymizedCount > 0) {
        this.logger.log(`Geolocation retention anonymized ${res.anonymizedCount} expired record(s).`);
      }
    } catch (err: any) {
      this.logger.warn(`Location retention purge skipped: ${err?.message}`);
    }
  }
}
