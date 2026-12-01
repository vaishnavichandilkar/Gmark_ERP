import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SaasCurrentUser } from './decorators/saas-auth.decorators';
import { SaasJwtAuthGuard } from './guards/saas-jwt-auth.guard';
import { SaasPlatformAdminGuard } from './guards/saas-platform-admin.guard';
import { SaasSuperAdminService } from './saas-superadmin.service';
import {
  AdminSubscriptionStatusDto,
  UpdateTrialConfigDto,
} from './dto/saas-phase3.dto';

@ApiTags('SaaS Platform Super Admin')
@ApiBearerAuth()
@Controller('saas/superadmin')
@UseGuards(SaasJwtAuthGuard, SaasPlatformAdminGuard)
export class SaasSuperAdminController {
  constructor(private readonly superAdminService: SaasSuperAdminService) {}

  private extractMeta(req: any) {
    return {
      ipAddress:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  @Get('organizations')
  @ApiOperation({ summary: 'Platform operator view across all SaaS organizations' })
  listOrganizations() {
    return this.superAdminService.listOrganizations();
  }

  @Patch('organizations/:orgId/subscription-status')
  @ApiOperation({ summary: 'Override/transition organization subscription status (PAST_DUE, SUSPENDED, ACTIVE, etc.)' })
  updateSubscriptionStatus(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: AdminSubscriptionStatusDto,
    @Req() req: any,
  ) {
    return this.superAdminService.updateSubscriptionStatus(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }

  @Put('trial-config')
  @ApiOperation({ summary: 'Configure platform-wide SaaS trial rules and quota defaults' })
  updateTrialConfig(
    @SaasCurrentUser() user: any,
    @Body() dto: UpdateTrialConfigDto,
    @Req() req: any,
  ) {
    return this.superAdminService.updateTrialConfig(
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }

  @Get('provisioning-jobs')
  @ApiOperation({ summary: 'Inspect cross-service provisioning jobs across organizations' })
  listProvisioningJobs(@Query('organizationId') organizationId?: string) {
    return this.superAdminService.listProvisioningJobs(organizationId);
  }

  @Post('provisioning-jobs/:jobId/retry')
  @ApiOperation({ summary: 'Requeue a provisioning job safely using its original idempotency key' })
  retryJob(
    @Param('jobId') jobId: string,
    @SaasCurrentUser() user: any,
    @Req() req: any,
  ) {
    return this.superAdminService.retryProvisioningJob(
      jobId,
      user.accountId,
      this.extractMeta(req),
    );
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Inspect immutable SaaS control-plane audit logs' })
  listAuditLogs(@Query('organizationId') organizationId?: string) {
    return this.superAdminService.listAuditLogs(organizationId);
  }
}

