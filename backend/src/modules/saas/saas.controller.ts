import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SaasService } from './saas.service';
import {
  CalculateQuoteDto,
  ContactSalesDto,
  CreateCheckoutSessionDto,
  CreateRegistrationIntentDto,
} from './dto/saas.dto';

@ApiTags('SaaS Public Catalog & Selector')
@Controller('saas/public')
export class SaasController {
  constructor(private readonly saasService: SaasService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'Return central Gmark SaaS products, plans, add-ons, and discount rules' })
  getCatalog() {
    return this.saasService.getPublicCatalog();
  }

  @Post('quote')
  @ApiOperation({ summary: 'Calculate server-authoritative pricing quote for selected products' })
  calculateQuote(@Body() dto: CalculateQuoteDto) {
    return this.saasService.calculateQuote(dto);
  }

  @Post('checkout-sessions')
  @ApiOperation({ summary: 'Create a signed server-validated checkout selection session' })
  createCheckoutSession(@Body() dto: CreateCheckoutSessionDto) {
    return this.saasService.createCheckoutSession(dto);
  }

  @Get('checkout-sessions/:id')
  @ApiOperation({ summary: 'Verify and inspect a checkout selection session' })
  getCheckoutSession(@Param('id') id: string, @Query('token') token?: string) {
    return this.saasService.getCheckoutSession(id, token);
  }

  @Post('register-intent')
  @ApiOperation({ summary: 'Validate workspace registration and subscription selection (no fake payment)' })
  submitRegistrationIntent(@Body() dto: CreateRegistrationIntentDto) {
    return this.saasService.submitRegistrationIntent(dto);
  }

  @Post('contact-sales')
  @ApiOperation({ summary: 'Validate an enterprise Contact Sales request with selected products' })
  submitContactSales(@Body() dto: ContactSalesDto) {
    return this.saasService.submitContactSales(dto);
  }
}

