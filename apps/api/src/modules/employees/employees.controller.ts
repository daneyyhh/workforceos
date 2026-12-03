import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionAction } from '@prisma/client';
import { SkipResponseWrapper } from '../../common/interceptors/response.interceptor';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import {
  CreateEmployeeDto,
  DeactivateEmployeeDto,
  EmployeeQueryDto,
  UpdateEmployeeDto,
} from './employees.dto';
import { EmployeesService } from './employees.service';

@ApiTags('Employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @Get()
  @RequirePermissions({ module: 'employees', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Search, filter, sort, and paginate employees' })
  findAll(@Query() query: EmployeeQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.employeesService.findAll(query, actor);
  }

  @Get('next-code')
  @RequirePermissions({ module: 'employees', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Preview the next auto-generated employee code' })
  nextCode() {
    return this.employeesService.getNextEmployeeCode();
  }

  @Get('export/csv')
  @RequirePermissions({ module: 'employees', action: PermissionAction.EXPORT })
  @SkipResponseWrapper()
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="workforceos-employees.csv"')
  @ApiOperation({ summary: 'Export authorized employees as CSV' })
  exportCsv(@Query() query: EmployeeQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.employeesService.exportCsv(query, actor);
  }

  @Post('import/csv')
  @RequirePermissions({ module: 'employees', action: PermissionAction.CREATE })
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Bulk import employees from CSV' })
  importCsv(@UploadedFile() file: Express.Multer.File, @CurrentUser() actor: AuthUserContext) {
    if (!file) throw new BadRequestException('CSV file is required');
    return this.employeesService.importCsv(file.buffer, actor);
  }

  @Get(':id')
  @RequirePermissions({ module: 'employees', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get employee full profile with role-based field masking' })
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.employeesService.findOne(id, actor);
  }

  @Get(':id/tabs/:tab')
  @RequirePermissions({ module: 'employees', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get specific employee profile tab payload' })
  getTab(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('tab') tab: string,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.employeesService.getTabData(id, tab, actor);
  }

  @Post()
  @RequirePermissions({ module: 'employees', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Register a new employee and initialize balances/shift/account' })
  create(@Body() dto: CreateEmployeeDto, @CurrentUser() actor: AuthUserContext) {
    return this.employeesService.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermissions({ module: 'employees', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update employee details and record employment history' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.employeesService.update(id, dto, actor);
  }

  @Post(':id/deactivate')
  @RequirePermissions({ module: 'employees', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Deactivate employee and revoke user access while preserving records' })
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeactivateEmployeeDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.employeesService.deactivate(id, dto, actor);
  }

  @Post(':id/reactivate')
  @RequirePermissions({ module: 'employees', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Reactivate an inactive employee and restore user login status' })
  reactivate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.employeesService.reactivate(id, actor);
  }
}
