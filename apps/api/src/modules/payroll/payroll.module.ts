import { Module } from '@nestjs/common';
import { PayrollController } from './payroll.controller';
import { PayrollPdfService } from './payroll-pdf.service';
import { PayrollService } from './payroll.service';

@Module({
  controllers: [PayrollController],
  providers: [PayrollService, PayrollPdfService],
  exports: [PayrollService, PayrollPdfService],
})
export class PayrollModule {}
