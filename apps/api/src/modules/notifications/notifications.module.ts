import {
  Body,
  Controller,
  Get,
  Global,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionAction } from '@prisma/client';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import {
  BroadcastNotificationDto,
  NotificationQueryDto,
  UpdateNotificationPreferenceDto,
} from './notifications.dto';
import { NotificationScheduler } from './notifications.scheduler';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List my in-app notifications' })
  list(@CurrentUser() user: AuthUserContext, @Query() query: NotificationQueryDto) {
    return this.service.list(user.userId, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Count unread in-app notifications' })
  async unread(@CurrentUser() user: AuthUserContext) {
    return { count: await this.service.unreadCount(user.userId) };
  }

  @Get('preferences')
  @ApiOperation({ summary: 'Get my notification preferences' })
  preferences(@CurrentUser() user: AuthUserContext) {
    return this.service.getPreferences(user.userId);
  }

  @Patch('preferences')
  @ApiOperation({ summary: 'Update my notification preferences' })
  updatePreferences(
    @CurrentUser() user: AuthUserContext,
    @Body() dto: UpdateNotificationPreferenceDto,
  ) {
    return this.service.updatePreferences(user.userId, dto);
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all my notifications as read' })
  readAll(@CurrentUser() user: AuthUserContext) {
    return this.service.markAllRead(user.userId);
  }

  @Post('broadcast')
  @RequirePermissions({ module: 'notifications', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Send an in-app announcement to selected users' })
  broadcast(@Body() dto: BroadcastNotificationDto, @CurrentUser() actor: AuthUserContext) {
    return this.service.broadcast(dto, actor);
  }

  @Post(':id/read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  markRead(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUserContext) {
    return this.service.markRead(user.userId, id);
  }
}

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationScheduler],
  exports: [NotificationsService],
})
export class NotificationsModule {}
