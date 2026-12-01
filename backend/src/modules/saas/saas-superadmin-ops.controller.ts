import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SaasProductCode } from '@prisma/client';
import { SaasCurrentUser } from './decorators/saas-auth.decorators';
import { SaasJwtAuthGuard } from './guards/saas-jwt-auth.guard';
import { SaasPlatformAdminGuard } from './guards/saas-platform-admin.guard';
import { SaasSuperAdminService } from './saas-superadmin.service';
import {
  AdminQueryOrgsDto,
  AdminReconcileWebhookDto,
  AdminUpdatePlanDto,
  AdminUpdateProductDto,
} from './dto/saas-phase5-admin.dto';

@ApiTags('SaaS Platform Super Admin (Operations & Reconciliation)')
@ApiBearerAuth()
@Controller('saas/superadmin')
@UseGuards(SaasJwtAuthGuard, SaasPlatformAdminGuard)
export class SaasSuperAdminOpsController {
  constructor(private readonly superAdminService: SaasSuperAdminService) {}

  private extractMeta(req: any) {
    return {
      ipAddress:
        (req.headers?.['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers?.['user-agent'],
    };
  }

  @Get('overview')
  @ApiOperation({ summary: 'System health, database/service readiness, and platform metrics' })
  getOverview() {
    return this.superAdminService.getSystemHealthOverview();
  }

  @Get('organizations/search')
  @ApiOperation({
    summary: 'Search and filter organizations by customer email/name, subscription state, or product',
  })
  searchOrganizations(@Query() query: AdminQueryOrgsDto) {
    return this.superAdminService.searchOrganizations(query);
  }

  @Get('catalog')
  @ApiOperation({ summary: 'View configurable database product catalog, plans, limits, and trial policy' })
  getCatalogAndPlans() {
    return this.superAdminService.getCatalogAndPlans();
  }

  @Patch('catalog/products/:productCode')
  @ApiOperation({ summary: 'Update SaaS product pricing or availability' })
  updateProduct(
    @Param('productCode') productCode: SaasProductCode,
    @SaasCurrentUser() admin: any,
    @Body() dto: AdminUpdateProductDto,
    @Req() req: any,
  ) {
    return this.superAdminService.updateProductConfig(
      productCode,
      dto,
      admin.accountId,
      this.extractMeta(req),
    );
  }

  @Patch('catalog/plans/:planCode')
  @ApiOperation({ summary: 'Update subscription plan pricing, discounts, or visibility' })
  updatePlan(
    @Param('planCode') planCode: string,
    @SaasCurrentUser() admin: any,
    @Body() dto: AdminUpdatePlanDto,
    @Req() req: any,
  ) {
    return this.superAdminService.updatePlanConfig(
      planCode,
      dto,
      admin.accountId,
      this.extractMeta(req),
    );
  }

  @Get('payments')
  @ApiOperation({ summary: 'Review invoices, payment transactions, webhook events, and reconciliation alerts' })
  listPaymentsAndWebhooks(
    @Query('status') status?: string,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.superAdminService.listPaymentsAndWebhooks({ status, organizationId });
  }

  @Post('payments/webhooks/:eventId/reconcile')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve delayed, mismatched, or unmatched payment webhook events with audit trail' })
  reconcileWebhook(
    @Param('eventId') eventId: string,
    @SaasCurrentUser() admin: any,
    @Body() dto: AdminReconcileWebhookDto,
    @Req() req: any,
  ) {
    return this.superAdminService.reconcileWebhookEvent(
      eventId,
      dto,
      admin.accountId,
      this.extractMeta(req),
    );
  }
}
