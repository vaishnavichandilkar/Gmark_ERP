import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  RequireOrgRoles,
  SaasCurrentUser,
  SaasPublic,
  SaasRateLimit,
} from './decorators/saas-auth.decorators';
import { SaasJwtAuthGuard } from './guards/saas-jwt-auth.guard';
import { SaasOrgMemberGuard } from './guards/saas-org-member.guard';
import { SaasRateLimitGuard } from './guards/saas-rate-limit.guard';
import { SaasBillingService } from './saas-billing.service';
import { CreateOrgCheckoutDto } from './dto/saas-phase3.dto';

@ApiTags('SaaS Billing, Checkout & Webhooks')
@Controller('saas')
@UseGuards(SaasRateLimitGuard, SaasJwtAuthGuard)
export class SaasBillingController {
  constructor(private readonly billingService: SaasBillingService) {}

  private extractMeta(req: any) {
    return {
      ipAddress:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  @ApiBearerAuth()
  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @Post('orgs/:orgId/checkout')
  @ApiOperation({ summary: 'Create organization checkout session and GST invoice' })
  createCheckout(
    @Param('orgId') orgId: string,
    @SaasCurrentUser() user: any,
    @Body() dto: CreateOrgCheckoutDto,
    @Req() req: any,
  ) {
    return this.billingService.createOrganizationCheckout(
      orgId,
      user.accountId,
      dto,
      this.extractMeta(req),
    );
  }

  @ApiBearerAuth()
  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @Get('orgs/:orgId/billing/invoices')
  @ApiOperation({ summary: 'List organization invoices and line items' })
  listInvoices(@Param('orgId') orgId: string) {
    return this.billingService.listInvoices(orgId);
  }

  @ApiBearerAuth()
  @UseGuards(SaasOrgMemberGuard)
  @RequireOrgRoles('OWNER', 'ADMIN', 'BILLING_MANAGER')
  @Get('orgs/:orgId/billing/transactions')
  @ApiOperation({ summary: 'List organization payment transactions' })
  listTransactions(@Param('orgId') orgId: string) {
    return this.billingService.listTransactions(orgId);
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'pay_webhook', limit: 60, windowSeconds: 60 })
  @Post('webhooks/payments/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Handle signed payment provider webhooks idempotently' })
  handleWebhook(
    @Param('provider') provider: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: Record<string, any>,
    @Req() req: any,
  ) {
    const rawBody =
      typeof req.rawBody === 'string'
        ? req.rawBody
        : Buffer.isBuffer(req.rawBody)
          ? req.rawBody.toString('utf8')
          : JSON.stringify(body || {});

    return this.billingService.handlePaymentWebhook({
      provider,
      rawBody,
      headers,
      parsedBody: body,
    });
  }
}
