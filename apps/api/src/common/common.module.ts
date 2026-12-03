import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { HierarchyScopeService } from './security/rbac';
import { StorageService } from './storage/storage.service';
import { MailService } from './mail/mail.service';
import { RealtimeGateway } from './realtime/realtime.gateway';

@Global()
@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret_workforceos_change_me',
    }),
  ],
  providers: [HierarchyScopeService, StorageService, MailService, RealtimeGateway],
  exports: [HierarchyScopeService, StorageService, MailService, RealtimeGateway, JwtModule],
})
export class CommonModule {}
