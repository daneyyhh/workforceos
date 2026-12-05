import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { PrismaModule } from './common/prisma/prisma.module';
import { JwtAuthGuard, PermissionsGuard } from './common/security/rbac';
import { AssetsModule } from './modules/assets/assets.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { AuthModule } from './modules/auth/auth.module';
import { CandidatesModule } from './modules/candidates/candidates.module';
import { ClientsModule } from './modules/clients/clients.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { DesignationsModule } from './modules/designations/designations.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { HealthModule } from './modules/health/health.module';
import { HolidaysModule } from './modules/holidays/holidays.module';
import { InterviewsModule } from './modules/interviews/interviews.module';
import { LeaveModule } from './modules/leave/leave.module';
import { LegalModule } from './modules/legal/legal.module';
import { PublicContactModule } from './modules/public-contact/public-contact.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OffboardingModule } from './modules/offboarding/offboarding.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { OrganizationModule } from './modules/organization/organization.module';
import { PayrollModule } from './modules/payroll/payroll.module';
import { PerformanceModule } from './modules/performance/performance.module';
import { RecruitmentModule } from './modules/recruitment/recruitment.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RolesModule } from './modules/roles/roles.module';
import { AttendanceV2Module } from './modules/attendance-v2/attendance-v2.module';
import { BiometricsModule } from './modules/biometrics/biometrics.module';
import { OvertimeModule } from './modules/overtime/overtime.module';
import { SettingsModule } from './modules/settings/settings.module';
import { ShiftsModule } from './modules/shifts/shifts.module';
import { ShiftsV2Module } from './modules/shifts-v2/shifts-v2.module';
import { TalentModule } from './modules/talent/talent.module';
import { UsersModule } from './modules/users/users.module';
import { WorkforceModule } from './modules/workforce/workforce.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    ...(process.env.VERCEL ? [] : [ScheduleModule.forRoot()]),
    PrismaModule,
    CommonModule,
    HealthModule,
    AuthModule,
    UsersModule,
    RolesModule,
    EmployeesModule,
    DepartmentsModule,
    DesignationsModule,
    OrganizationModule,
    AttendanceV2Module,
    AttendanceModule,
    BiometricsModule,
    ShiftsV2Module,
    ShiftsModule,
    HolidaysModule,
    LeaveModule,
    OvertimeModule,
    PayrollModule,
    WorkforceModule,
    RecruitmentModule,
    CandidatesModule,
    InterviewsModule,
    TalentModule,
    OnboardingModule,
    OffboardingModule,
    PerformanceModule,
    AssetsModule,
    ClientsModule,
    DocumentsModule,
    NotificationsModule,
    ReportsModule,
    DashboardModule,
    SettingsModule,
    LegalModule,
    PublicContactModule,
    AuditLogsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
