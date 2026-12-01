import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireOrgRoles, SaasCurrentUser } from './decorators/saas-auth.decorators';
import { SaasJwtAuthGuard } from './guards/saas-jwt-auth.guard';
import { SaasOrgMemberGuard } from './guards/saas-org-member.guard';
import { SaasSubscriptionsService } from './saas-subscriptions.service';
import {
  CancelSubscriptionDto,
  RequestPlanChangeDto,
  SaasUpgradeProductsDto,
  StartTrialDto,
} from './dto/saas-phase3.dto';
import { DowngradeProductsDto } from './dto/saas-phase5-admin.dto';

@ApiTags('SaaS Organization Subscriptions & Entitlements')
@ApiBearerAuth()
@Controller('saas/orgs/:orgId/subscriptions')
@UseGuards(SaasJwtAuthGuard, SaasOrgMemberGuard)
export class SaasSubscriptionsController {
  constructor(private readonly subscriptionsService: SaasSubscriptionsService) {}

  private extractMeta(req: any) {
    return {
      ipAddress:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  @Get('current')
  @ApiOperation({ summary: 'Get active/latest subscription, line items, and evaluated access status' })
  getCurrent(@Param('orgId') orgId: string) {
    return this.subscriptionsService.getCurrentSubscription(orgId);
  }

  @Get('entitlements')
  @ApiOperation({ summary: 'Resolve normalized tenant entitlements per product (ERP, CMMS, IOT_SCADA)' })
  getEntitlements(@Param('orgId') orgId: string) {
    return this.subscriptionsService.getEntitlements(orgId);
  }

  @Get('history')
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @ApiOperation({ summary: 'View organization subscription lifecycle history' })
  getHistory(@Param('orgId') orgId: string) {
    return this.subscriptionsService.getSubscriptionHistory(orgId);
  }

  @Post('trial')
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @ApiOperation({ summary: 'Start a configured free trial for selected products' })
  startTrial(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: StartTrialDto,
    @Req() req: any,
  ) {
    return this.subscriptionsService.startTrial(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }

  @Post('plan-change')
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request product/plan upgrade or downgrade (checkout enforced for paid upgrades)' })
  requestPlanChange(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: RequestPlanChangeDto,
    @Req() req: any,
  ) {
    return this.subscriptionsService.requestPlanChange(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }

  @Post('upgrade-products')
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Add ERP, CMMS, or IoT to existing organization workspace with validated diff pricing & safe link provisioning',
  })
  upgradeProducts(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: SaasUpgradeProductsDto,
    @Req() req: any,
  ) {
    return this.subscriptionsService.upgradeProducts(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }

  @Post('downgrade')
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Remove selected products from an organization subscription while preserving all customer tenant business data',
  })
  downgradeProducts(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: DowngradeProductsDto,
    @Req() req: any,
  ) {
    return this.subscriptionsService.downgradeProducts(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }

  @Post('cancel')
  @RequireOrgRoles('OWNER', 'BILLING_MANAGER')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel organization subscription (immediate or period-end)' })
  cancel(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: CancelSubscriptionDto,
    @Req() req: any,
  ) {
    return this.subscriptionsService.cancelSubscription(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }
}

