import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionAction } from '@prisma/client';
import { Response } from 'express';
import { SkipResponseWrapper } from '../../common/interceptors/response.interceptor';
import { AuthUserContext, CurrentUser, RequirePermissions } from '../../common/security/rbac';
import {
  AssignCandidateJobDto,
  CandidateQueryDto,
  CandidatesModule,
  CandidatesService,
  ConvertCandidateDto,
  CreateCandidateDto,
  CreateOfferDto,
  OfferQueryDto,
  UpdateCandidateDto,
  UpdateCandidateStageDto,
  UpdateOfferStatusDto,
} from '../candidates/candidates.module';
import {
  InterviewQueryDto,
  InterviewsModule,
  InterviewsService,
  ScheduleInterviewDto,
  SubmitFeedbackDto,
  UpdateInterviewDto,
} from '../interviews/interviews.module';
import {
  CreateJobOpeningDto,
  JobQueryDto,
  RecruitmentModule,
  RecruitmentService,
  UpdateJobOpeningDto,
} from '../recruitment/recruitment.module';

const MAX_RESUME_BYTES = 10 * 1024 * 1024;

@ApiTags('Talent Management')
@ApiBearerAuth()
@Controller('talent')
export class TalentController {
  constructor(
    private readonly recruitment: RecruitmentService,
    private readonly candidates: CandidatesService,
    private readonly interviews: InterviewsService,
  ) {}

  @Get('dashboard')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get Talent dashboard KPIs, pipeline counts, conversion rate, and recent activity' })
  dashboard(@CurrentUser() actor: AuthUserContext) {
    return this.recruitment.getPipelineSummary(actor);
  }

  @Get('jobs')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List job openings' })
  listJobs(@Query() query: JobQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.recruitment.findAllJobs(query, actor);
  }

  @Post('jobs')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Create a job opening' })
  createJob(@Body() dto: CreateJobOpeningDto, @CurrentUser() actor: AuthUserContext) {
    return this.recruitment.createJob(dto, actor);
  }

  @Get('jobs/:id')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get job opening detail' })
  getJob(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.recruitment.findOneJob(id, actor);
  }

  @Patch('jobs/:id')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update job opening' })
  updateJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateJobOpeningDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.recruitment.updateJob(id, dto, actor);
  }

  @Delete('jobs/:id')
  @RequirePermissions({ module: 'recruitment', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Archive or delete job opening' })
  deleteJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('permanent') permanent: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.recruitment.deleteOrArchiveJob(id, actor, permanent === 'true');
  }

  @Get('candidates')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List, search, filter, and sort candidates' })
  listCandidates(@Query() query: CandidateQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.candidates.findAll(query, actor);
  }

  @Get('candidates/export/csv')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.EXPORT })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Export candidates CSV (protected by candidates:EXPORT)' })
  async exportCandidates(
    @Query() query: CandidateQueryDto,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.candidates.exportCsv(query, actor);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="workforceos-candidates.csv"');
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(Buffer.from(csv, 'utf8'));
  }

  @Post('candidates')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Register a candidate' })
  createCandidate(@Body() dto: CreateCandidateDto, @CurrentUser() actor: AuthUserContext) {
    return this.candidates.create(dto, actor);
  }

  @Get('candidates/:id')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'View full candidate profile' })
  getCandidate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.candidates.findOne(id, actor);
  }

  @Patch('candidates/:id')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update candidate profile' })
  updateCandidate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCandidateDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.candidates.update(id, dto, actor);
  }

  @Delete('candidates/:id')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.DELETE })
  @ApiOperation({ summary: 'Archive candidate record' })
  archiveCandidate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.candidates.archiveOrDelete(id, actor);
  }

  @Post('candidates/:id/applications')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Assign candidate to a job opening' })
  assignJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignCandidateJobDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.candidates.assignToJob(id, dto, actor);
  }

  @Post('candidates/:id/stage')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update candidate recruitment stage with history' })
  postStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCandidateStageDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.candidates.updateStage(id, dto, actor);
  }

  @Patch('candidates/:id/stage')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Update candidate recruitment stage (PATCH alias)' })
  patchStage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCandidateStageDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.candidates.updateStage(id, dto, actor);
  }

  @Post('candidates/:id/resume')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.UPDATE })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_RESUME_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload candidate resume securely to private storage' })
  uploadResume(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthUserContext,
  ) {
    if (!file) throw new BadRequestException('Resume file is required');
    return this.candidates.uploadResume(id, file, actor);
  }

  @Get('candidates/:id/resume-url')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get short-lived signed resume download URL' })
  getResumeUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('documentId') documentId: string | undefined,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.candidates.getResumeDownloadUrl(id, actor, documentId);
  }

  @Get('candidates/:id/documents/:docId/download')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Authenticated download of candidate document' })
  async downloadDoc(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.candidates.downloadDocumentStream(id, actor, docId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer);
  }

  @Post('candidates/:id/convert')
  @RequirePermissions({ module: 'employees', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Convert candidate to employee and launch onboarding' })
  convert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertCandidateDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.candidates.convertToEmployee(id, dto, actor);
  }

  @Get('interviews')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List interviews' })
  listInterviews(@Query() query: InterviewQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.interviews.findAll(query, actor);
  }

  @Post('interviews')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.CREATE })
  @ApiOperation({ summary: 'Schedule interview' })
  scheduleInterview(@Body() dto: ScheduleInterviewDto, @CurrentUser() actor: AuthUserContext) {
    return this.interviews.schedule(dto, actor);
  }

  @Get('interviews/:id')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.READ })
  @ApiOperation({ summary: 'Get interview detail' })
  getInterview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUserContext) {
    return this.interviews.findOne(id, actor);
  }

  @Patch('interviews/:id')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Reschedule or cancel interview' })
  updateInterview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInterviewDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.interviews.update(id, dto, actor);
  }

  @Patch('interviews/:id/feedback')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Submit interview feedback' })
  patchFeedback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitFeedbackDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.interviews.submitFeedback(id, dto, actor);
  }

  @Post('interviews/:id/feedback')
  @RequirePermissions({ module: 'interviews', action: PermissionAction.UPDATE })
  @ApiOperation({ summary: 'Submit interview feedback (POST alias)' })
  postFeedback(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitFeedbackDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.interviews.submitFeedback(id, dto, actor);
  }

  @Get('offers')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @ApiOperation({ summary: 'List job offers' })
  listOffers(@Query() query: OfferQueryDto, @CurrentUser() actor: AuthUserContext) {
    return this.candidates.listOffers(query, actor);
  }

  @Post('offers')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Generate job offer for a candidate' })
  createOffer(@Body() dto: CreateOfferDto, @CurrentUser() actor: AuthUserContext) {
    if (!dto.candidateId) {
      throw new BadRequestException('candidateId is required when issuing an offer');
    }
    return this.candidates.createOffer(dto.candidateId, dto, actor);
  }

  @Patch('offers/:offerId')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.APPROVE })
  @ApiOperation({ summary: 'Update offer status (send, accept, decline, withdraw)' })
  updateOffer(
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() dto: UpdateOfferStatusDto,
    @CurrentUser() actor: AuthUserContext,
  ) {
    return this.candidates.updateOfferStatus(offerId, dto, actor);
  }

  @Get('offers/:offerId/pdf')
  @RequirePermissions({ module: 'candidates', action: PermissionAction.READ })
  @SkipResponseWrapper()
  @ApiOperation({ summary: 'Download offer letter PDF' })
  async offerPdf(
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @CurrentUser() actor: AuthUserContext,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.candidates.generateOfferPdf(offerId, actor);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer);
  }
}

@Module({
  imports: [RecruitmentModule, CandidatesModule, InterviewsModule],
  controllers: [TalentController],
})
export class TalentModule {}
