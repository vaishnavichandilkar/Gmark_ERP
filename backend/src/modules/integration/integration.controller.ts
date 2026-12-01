import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { IntegrationEntityType } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { ServiceAuthGuard } from './service-auth.guard';
import { IntegrationService } from './integration.service';
import {
  CreateCmmsWorkOrderProxyDto,
  CreateIntegrationLinkDto,
  CreateInternalPurchaseOrderDto,
  InternalLinkDto,
  InternalTenantPaginationDto,
  PaginationQueryDto,
  RecordInventoryIssueDto,
  SyncExternalEmployeeDto,
  SyncRolePermissionsDto,
  VerifyTokenDto,
} from './dto/integration.dto';

@ApiTags('Integration')
@Controller('integration')
export class IntegrationController {
  constructor(private readonly integrationService: IntegrationService) {}

  private tenantIdFrom(req: any): number {
    return Number(req.user?.effectiveAdminId ?? req.user?.userId ?? req.user?.id);
  }

  @Post('auth/verify-token')
  @UseGuards(ServiceAuthGuard)
  @ApiHeader({ name: 'x-integration-service', required: true })
  @ApiHeader({ name: 'x-integration-timestamp', required: true })
  @ApiHeader({ name: 'x-integration-signature', required: true })
  @ApiOperation({ summary: 'Verify ERP JWT server-side and return canonical user, tenant, and permissions' })
  @ApiResponse({ status: 201, description: 'Verified identity and mapped CMMS permissions.' })
  async verifyToken(@Body() dto: VerifyTokenDto) {
    return this.integrationService.verifyErpToken(dto.token);
  }

  @Get('context')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get canonical identity, tenant, and cross-system permission context' })
  async getContext(@Request() req: any) {
    return this.integrationService.getIntegrationContext(req.user);
  }

  @Get('permissions/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get ERP and mapped CMMS permissions for the authenticated user' })
  async getMyMappedPermissions(@Request() req: any) {
    const ctx = await this.integrationService.getIntegrationContext(req.user);
    return {
      canonicalIdentityId: ctx.canonicalIdentityId,
      erpTenantId: ctx.erpTenantId,
      cmmsRole: ctx.cmmsRole,
      erpPermissions: ctx.erpPermissions,
      cmmsPermissions: ctx.cmmsPermissions,
    };
  }

  @Get('assets')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('MASTER_ASSET', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List paginated ERP AssetMaster records with CMMS machine links' })
  async listAssets(@Request() req: any, @Query() query: PaginationQueryDto) {
    return this.integrationService.getPaginatedAssets(this.tenantIdFrom(req), query);
  }

  @Get('suppliers')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('MASTER_ACCOUNT', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List paginated active ERP supplier accounts with CMMS supplier links' })
  async listSuppliers(@Request() req: any, @Query() query: PaginationQueryDto) {
    return this.integrationService.getPaginatedSuppliers(this.tenantIdFrom(req), query);
  }

  @Get('products')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('MASTER_PRODUCT', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List paginated ERP products with CMMS spare-part links' })
  async listProducts(@Request() req: any, @Query() query: PaginationQueryDto) {
    return this.integrationService.getPaginatedProducts(this.tenantIdFrom(req), query);
  }

  @Get('inventory/availability')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('INVENTORY', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get paginated ERP stock availability for spare parts integration' })
  async getInventoryAvailability(@Request() req: any, @Query() query: PaginationQueryDto) {
    return this.integrationService.getInventoryAvailability(this.tenantIdFrom(req), query);
  }

  @Get('inventory/issues')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('INVENTORY', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List CMMS maintenance spare inventory issues recorded in ERP' })
  async getInventoryIssues(@Request() req: any, @Query() query: PaginationQueryDto) {
    return this.integrationService.getInventoryIssues(this.tenantIdFrom(req), query);
  }

  @Get('links')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('MASTER_ASSET', 'can_view')
  @ApiBearerAuth()
  @ApiQuery({ name: 'entityType', enum: IntegrationEntityType, required: false })
  @ApiOperation({ summary: 'List ERP-to-CMMS integration links for the current tenant' })
  async listLinks(
    @Request() req: any,
    @Query('entityType') entityType?: IntegrationEntityType,
  ) {
    return this.integrationService.listLinks(this.tenantIdFrom(req), entityType);
  }

  @Post('links')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('MASTER_ASSET', 'can_edit')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create or update an ERP-to-CMMS entity mapping link' })
  async upsertLink(@Request() req: any, @Body() dto: CreateIntegrationLinkDto) {
    return this.integrationService.upsertLink(this.tenantIdFrom(req), dto);
  }

  // --- Internal HMAC-signed service-to-service endpoints ---

  @Get('internal/assets')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: paginated assets for a verified ERP tenant' })
  async internalAssets(@Query() query: InternalTenantPaginationDto) {
    return this.integrationService.getPaginatedAssets(query.tenantId, query);
  }

  @Get('internal/suppliers')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: paginated suppliers for a verified ERP tenant' })
  async internalSuppliers(@Query() query: InternalTenantPaginationDto) {
    return this.integrationService.getPaginatedSuppliers(query.tenantId, query);
  }

  @Get('internal/products')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: paginated products for a verified ERP tenant' })
  async internalProducts(@Query() query: InternalTenantPaginationDto) {
    return this.integrationService.getPaginatedProducts(query.tenantId, query);
  }

  @Get('internal/inventory/availability')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: inventory availability for a verified ERP tenant' })
  async internalInventory(@Query() query: InternalTenantPaginationDto) {
    return this.integrationService.getInventoryAvailability(query.tenantId, query);
  }

  @Post('internal/links')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: record entity mapping link from CMMS' })
  async internalUpsertLink(@Body() dto: InternalLinkDto) {
    return this.integrationService.upsertLink(dto.tenantId, dto);
  }

  @Post('internal/purchase-orders')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: create Purchase Order from CMMS Work Order' })
  async internalCreatePo(@Body() dto: CreateInternalPurchaseOrderDto) {
    return this.integrationService.createInternalPurchaseOrder(dto);
  }

  @Post('internal/inventory/issue')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: record idempotent CMMS spare issue in ERP' })
  async internalRecordInventoryIssue(@Body() dto: RecordInventoryIssueDto) {
    return this.integrationService.recordMaintenanceInventoryIssue(dto);
  }

  @Post('internal/access-control/sync-role-permissions')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: sync Software Role & employee ERP permissions from CMMS Manage Access' })
  async internalSyncRolePermissions(@Body() dto: SyncRolePermissionsDto) {
    return this.integrationService.syncRolePermissions(dto);
  }

  @Get('internal/employees')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: list ERP employees with completeness metadata for a verified tenant' })
  async internalListEmployees(@Query('tenantId') tenantId: string) {
    return this.integrationService.listInternalEmployees(Number(tenantId));
  }

  @Post('internal/employees/sync')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Internal service contract: create or update an ERP employee from CMMS Employee Master' })
  async internalSyncEmployee(@Body() dto: SyncExternalEmployeeDto) {
    return this.integrationService.syncExternalEmployee(dto);
  }

  // --- ERP -> CMMS orchestrated contracts ---

  @Get('cmms/work-orders')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('WORK_ORDERS', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Fetch CMMS work orders scoped to the authenticated ERP tenant' })
  async getCmmsWorkOrders(@Request() req: any, @Query() query: PaginationQueryDto) {
    return this.integrationService.proxyGetWorkOrders(req.user, query);
  }

  @Post('cmms/work-orders')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('WORK_ORDERS', 'can_add')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a CMMS work order from ERP scoped to the authenticated tenant' })
  async createCmmsWorkOrder(
    @Request() req: any,
    @Body() dto: CreateCmmsWorkOrderProxyDto,
  ) {
    return this.integrationService.proxyCreateWorkOrder(req.user, dto);
  }

  @Get('cmms/devices')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('SCADA_DEVICES', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Fetch CMMS IoT devices scoped to the authenticated ERP tenant' })
  async getCmmsDevices(@Request() req: any) {
    return this.integrationService.proxyGetDevices(req.user);
  }

  @Get('cmms/alerts')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('SCADA_ALERTS', 'can_view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Fetch CMMS IoT alerts scoped to the authenticated ERP tenant' })
  async getCmmsAlerts(@Request() req: any) {
    return this.integrationService.proxyGetAlerts(req.user);
  }
}
