import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  RequireOrgRoles,
  SaasCurrentOrg,
  SaasCurrentUser,
} from './decorators/saas-auth.decorators';
import { SaasJwtAuthGuard } from './guards/saas-jwt-auth.guard';
import { SaasOrgMemberGuard } from './guards/saas-org-member.guard';
import { SaasOrgsService } from './saas-orgs.service';
import { SaasProvisioningService } from './saas-provisioning.service';
import {
  AcceptInvitationDto,
  CreateOrganizationDto,
  InviteMemberDto,
  SaasUpdateProductAccessDto,
  UpdateMemberRoleDto,
} from './dto/saas-phase3.dto';

@ApiTags('SaaS Organizations & Memberships')
@ApiBearerAuth()
@Controller('saas/orgs')
@UseGuards(SaasJwtAuthGuard)
export class SaasOrgsController {
  constructor(
    private readonly orgsService: SaasOrgsService,
    private readonly provisioningService: SaasProvisioningService,
  ) {}

  private extractMeta(req: any) {
    return {
      ipAddress:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  @Get()
  @ApiOperation({ summary: 'List organizations where authenticated user holds active membership' })
  listMyOrgs(@SaasCurrentUser() user: any) {
    return this.orgsService.listUserOrganizations(user.accountId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new SaaS organization under authenticated account' })
  createOrg(
    @SaasCurrentUser() user: any,
    @Body() dto: CreateOrganizationDto,
    @Req() req: any,
  ) {
    return this.orgsService.createOrganization(user.accountId, dto, this.extractMeta(req));
  }

  @Post('invitations/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept organization invitation matching signed-in account email' })
  acceptInvitation(
    @SaasCurrentUser() user: any,
    @Body() dto: AcceptInvitationDto,
    @Req() req: any,
  ) {
    return this.orgsService.acceptInvitation(user.accountId, dto.token, this.extractMeta(req));
  }

  @UseGuards(SaasOrgMemberGuard)
  @Get(':orgId')
  @ApiOperation({ summary: 'Get organization profile, bindings, subscriptions & entitlements' })
  getOrg(@Param('orgId') orgId: string) {
    return this.orgsService.getOrganizationDetail(orgId);
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Get(':orgId/members')
  @ApiOperation({ summary: 'List organization members and pending invitations' })
  listMembers(@Param('orgId') orgId: string) {
    return this.orgsService.listMembers(orgId);
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Post(':orgId/invitations')
  @ApiOperation({ summary: 'Invite a new member to organization by email' })
  inviteMember(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @SaasCurrentOrg() orgCtx: any,
    @Body() dto: InviteMemberDto,
    @Req() req: any,
  ) {
    return this.orgsService.inviteMember(
      orgId,
      {
        accountId: user.accountId,
        role: orgCtx.role,
        orgName: orgCtx.organization.name,
      },
      dto,
      this.extractMeta(req),
    );
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Patch(':orgId/members/:memberId/role')
  @ApiOperation({ summary: 'Update member organization role with privilege guards' })
  updateMemberRole(
    @Param('orgId') orgId: string,
    @Param('memberId') memberId: string,
    @SaasCurrentUser() user: any,
    @SaasCurrentOrg() orgCtx: any,
    @Body() dto: UpdateMemberRoleDto,
    @Req() req: any,
  ) {
    return this.orgsService.updateMemberRole(
      orgId,
      memberId,
      { accountId: user.accountId, role: orgCtx.role },
      dto,
      this.extractMeta(req),
    );
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Delete(':orgId/members/:memberId')
  @ApiOperation({ summary: 'Revoke a member organization membership' })
  removeMember(
    @Param('orgId') orgId: string,
    @Param('memberId') memberId: string,
    @SaasCurrentUser() user: any,
    @SaasCurrentOrg() orgCtx: any,
    @Req() req: any,
  ) {
    return this.orgsService.removeMember(
      orgId,
      memberId,
      { accountId: user.accountId, role: orgCtx.role },
      this.extractMeta(req),
    );
  }

  @UseGuards(SaasOrgMemberGuard)
  @Get(':orgId/dashboard')
  @ApiOperation({
    summary:
      'Unified Customer Dashboard snapshot: org profile, active products, launch readiness, billing, members & notifications',
  })
  getDashboard(@Param('orgId') orgId: string, @SaasCurrentOrg() orgCtx: any) {
    return this.orgsService.getWorkspaceDashboard(orgId, orgCtx.role);
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Get(':orgId/provisioning')
  @ApiOperation({ summary: 'List organization product provisioning jobs and service bindings' })
  listProvisioning(@Param('orgId') orgId: string) {
    return this.provisioningService.listOrganizationJobs(orgId);
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Post(':orgId/provisioning/run')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Execute queued provisioning or sync service bindings for entitled products' })
  runProvisioning(@Param('orgId') orgId: string, @SaasCurrentUser() user: any) {
    return this.provisioningService.runOrganizationProvisioning(orgId, {
      actorAccountId: user.accountId,
    });
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Post(':orgId/provisioning/:jobId/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retry a failed or retry-scheduled provisioning job idempotently' })
  retryProvisioningJob(
    @Param('orgId') orgId: string,
    @Param('jobId') jobId: string,
    @SaasCurrentUser() user: any,
    @Req() req: any,
  ) {
    return this.provisioningService.retryOrganizationJob(
      orgId,
      jobId,
      user.accountId,
      this.extractMeta(req),
    );
  }

  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN')
  @Patch(':orgId/products/access')
  @ApiOperation({ summary: 'Update product access toggles within active subscription bounds and sync to downstream services' })
  updateProductAccess(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: SaasUpdateProductAccessDto,
    @Req() req: any,
  ) {
    return this.orgsService.updateProductAccessSettings(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }
}

