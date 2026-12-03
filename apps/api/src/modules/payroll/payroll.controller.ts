import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionAction } from '@prisma/client';
import { Response } from 'express';
import { SkipResponseWrapper } from '../../common/interceptors/response.interceptor';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import {
  AddPayrollAdjustmentDto,
  AssignEmployeeSalaryDto,
  CreatePayrollRunDto,
  CreateSalaryComponentDto,
  CreateSalaryStructureDto,
  MarkPayrollPaidDto,
  ReversePayrollRunDto,
  UpsertStatutoryRuleDto,
  UpsertTaxDeclarationDto,
} from './payroll.dto';
import { PayrollService } from './payroll.service';

@ApiTags('Payroll')
@ApiBearerAuth()
@Controller('payroll')
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get('components')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'List salary components' })
  listComponents() {
    return this.payrollService.listComponents();
  }

  @Post('components')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create salary component' })
  createComponent(@Body() dto: CreateSalaryComponentDto, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.createComponent(dto, actor);
  }

  @Get('structures')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'List salary structures' })
  listStructures() {
    return this.payrollService.listStructures();
  }

  @Post('structures')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create salary structure' })
  createStructure(@Body() dto: CreateSalaryStructureDto, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.createStructure(dto, actor);
  }

  @Get('statutory-rules')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'List configurable effective-dated statutory payroll rules' })
  listStatutoryRules() {
    return this.payrollService.listStatutoryRules();
  }

  @Post('statutory-rules')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Create or update an effective-dated Indian statutory rule' })
  upsertStatutoryRule(@Body() dto: UpsertStatutoryRuleDto, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.upsertStatutoryRule(dto, actor);
  }

  @Post('assignments')
  @RequirePermissions({ module: 'employee_financial', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Assign or revise effective-dated employee salary structure' })
  assignSalary(@Body() dto: AssignEmployeeSalaryDto, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.assignSalary(dto, actor);
  }

  @Get('assignments/:employeeId')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get employee salary assignment and revision history' })
  getSalaryHistory(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.payrollService.getEmployeeSalaryHistory(employeeId, actor);
  }

  @Get('runs')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'List payroll runs' })
  listRuns() {
    return this.payrollService.listRuns();
  }

  @Post('runs')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Create payroll run for a month/year period' })
  createRun(@Body() dto: CreatePayrollRunDto, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.createRun(dto, actor);
  }

  @Get('runs/:id')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Get payroll run items, breakdowns, and adjustments' })
  getRun(@Param('id', ParseUUIDPipe) id: string) {
    return this.payrollService.getRunDetails(id);
  }

  @Post('runs/:id/adjustments')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Add earning or deduction adjustment to unlocked payroll run' })
  addAdjustment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddPayrollAdjustmentDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.payrollService.addAdjustment(id, dto, actor);
  }

  @Post('runs/:id/calculate')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Calculate or preview payroll using Decimal arithmetic and statutory rules' })
  calculatePreview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.calculatePreview(id, actor);
  }

  @Post('runs/:id/approve')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Approve previewed payroll run' })
  approveRun(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.approveRun(id, actor);
  }

  @Post('runs/:id/finalize')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.FINALIZE })
  @ApiOperation({ summary: 'Finalize and lock payroll run, generating payslip snapshots' })
  finalizeRun(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.finalizeRun(id, actor);
  }

  @Post('runs/:id/mark-paid')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.PROCESS })
  @ApiOperation({ summary: 'Mark finalized payroll run as PAID' })
  markPaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkPayrollPaidDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.payrollService.markPaid(id, dto, actor);
  }

  @Post('runs/:id/reverse')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.FINALIZE })
  @ApiOperation({ summary: 'Reverse a finalized or paid payroll run with audit reason and unlock overtime records' })
  reverseRun(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReversePayrollRunDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.payrollService.reverseRun(id, dto, actor);
  }

  @Get('tax-declarations')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List authorized Indian FY tax declarations' })
  listTaxDeclarations(@Query('employeeId') employeeId: string | undefined, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.listTaxDeclarations(actor, employeeId);
  }

  @Post('tax-declarations')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Submit or update employee tax declaration (80C/80D/HRA/NPS)' })
  upsertTaxDeclaration(@Body() dto: UpsertTaxDeclarationDto, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.upsertTaxDeclaration(dto, actor);
  }

  @Get('payslips')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List authorized payslips' })
  listPayslips(@Query('employeeId') employeeId: string | undefined, @CurrentUser() actor: AuthUserContext) {
    return this.payrollService.listPayslips(employeeId, actor);
  }

  @Get('payslips/:id/pdf')
  @RequirePermissions({ module: 'payroll', action: PermissionAction.READ })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Download authorized payslip PDF' })
  async downloadPayslipPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { buffer, fileName } = await this.payrollService.getPayslipPdf(id, actor);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return new StreamableFile(buffer);
  }
}
