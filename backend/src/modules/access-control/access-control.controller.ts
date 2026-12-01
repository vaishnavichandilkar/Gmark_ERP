import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AccessControlService } from './access-control.service';
import {
  GetAccessUsersQueryDto,
  GetEmployeesDropdownQueryDto,
  SaveEmployeePermissionsDto,
  SaveRoleDto,
  ToggleUserAccessStatusDto,
} from './dto/access-control.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permission.guard';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';

@ApiTags('Access Control')
@Controller('access-control')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class AccessControlController {
  constructor(private readonly accessControlService: AccessControlService) {}

  private getAdminId(req: any): number {
    const id =
      req.user?.effectiveAdminId ??
      req.user?.userId ??
      req.user?.id ??
      req.user?.actualUserId;
    return Number(id);
  }

  private getActorUserId(req: any): number {
    return Number(req.user?.actualUserId ?? req.user?.userId ?? req.user?.id);
  }

  private ensureAuthorizedForManagement(req: any) {
    const role = (req.user?.rawRole || req.user?.role || '').toUpperCase();
    if (role === 'SUPERADMIN' || role === 'ADMIN' || role === 'SELLER') {
      return;
    }
    // Delegated access users are checked by PermissionsGuard on decorated routes
    if (!req.user) {
      throw new ForbiddenException('Unauthorized access');
    }
  }

  @Get('me')
  @ApiOperation({ summary: 'Get effective granular permissions for the current authenticated user' })
  @ApiResponse({ status: 200, description: 'Returns current user module permission map.' })
  async getMyPermissions(@Request() req) {
    return this.accessControlService.getMyPermissions(req.user);
  }

  @Get('modules-tree')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_view')
  @ApiOperation({ summary: 'Get hierarchical tree of active preference-filtered modules and sub-modules' })
  @ApiResponse({ status: 200, description: 'Returns active module tree sorted by display order.' })
  async getModulesTree(@Request() req) {
    return this.accessControlService.getModulesTree(req.user);
  }

  @Get('roles')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_view')
  @ApiOperation({ summary: 'List Software Roles with preference-filtered module permissions and assigned employees' })
  async listRoles(@Request() req) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    return this.accessControlService.listRoles(adminId, req.user);
  }

  @Get('roles/:roleKey')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_view')
  @ApiOperation({ summary: 'Get details and preference-filtered permission matrix for a Software Role' })
  async getRole(@Request() req, @Param('roleKey') roleKey: string) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    return this.accessControlService.getRole(adminId, roleKey, req.user);
  }

  @Post('roles')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_edit')
  @ApiOperation({ summary: 'Create or update a Software Role and assign employee permissions transactionally' })
  async createRole(@Request() req, @Body() dto: SaveRoleDto) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    const actorUserId = this.getActorUserId(req);
    return this.accessControlService.saveRole(adminId, actorUserId, null, dto, req.user);
  }

  @Put('roles/:roleKey')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_edit')
  @ApiOperation({ summary: 'Update a Software Role and re-sync assigned employee permissions transactionally' })
  async updateRole(
    @Request() req,
    @Param('roleKey') roleKey: string,
    @Body() dto: SaveRoleDto,
  ) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    const actorUserId = this.getActorUserId(req);
    return this.accessControlService.saveRole(adminId, actorUserId, roleKey, dto, req.user);
  }

  @Delete('roles/:roleKey')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_delete')
  @ApiOperation({ summary: 'Delete a Software Role and un-assign holders' })
  async deleteRole(@Request() req, @Param('roleKey') roleKey: string) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    return this.accessControlService.deleteRole(adminId, roleKey);
  }

  @Get('employees')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_view')
  @ApiOperation({ summary: 'Get employees from Employee Master for Manage Access selector' })
  @ApiResponse({ status: 200, description: 'Returns matching employees list.' })
  async getEmployeesDropdown(
    @Request() req,
    @Query() query: GetEmployeesDropdownQueryDto,
  ) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    return this.accessControlService.getEmployeesDropdown(
      adminId,
      query.status || 'ACTIVE',
      query.search,
    );
  }

  @Get('employees/:employeeId/permissions')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_view')
  @ApiOperation({ summary: 'Fetch saved permission matrix for a specific employee' })
  @ApiParam({ name: 'employeeId', type: Number })
  @ApiResponse({ status: 200, description: 'Returns employee permission tree and flags.' })
  async getEmployeePermissions(
    @Request() req,
    @Param('employeeId', ParseIntPipe) employeeId: number,
  ) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    return this.accessControlService.getEmployeePermissions(adminId, employeeId, req.user);
  }

  @Post('employees/:employeeId/permissions')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_edit')
  @ApiOperation({ summary: 'Persist granular employee module permissions transactionally and activate access' })
  @ApiParam({ name: 'employeeId', type: Number })
  @ApiResponse({ status: 200, description: 'Permissions persisted successfully.' })
  async saveEmployeePermissions(
    @Request() req,
    @Param('employeeId', ParseIntPipe) employeeId: number,
    @Body() dto: SaveEmployeePermissionsDto,
  ) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    const actorUserId = this.getActorUserId(req);
    return this.accessControlService.saveEmployeePermissions(
      adminId,
      actorUserId,
      employeeId,
      dto,
    );
  }

  @Put('employees/:employeeId/permissions')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_edit')
  @ApiOperation({ summary: 'Update granular employee module permissions transactionally (PUT alias)' })
  @ApiParam({ name: 'employeeId', type: Number })
  async updateEmployeePermissions(
    @Request() req,
    @Param('employeeId', ParseIntPipe) employeeId: number,
    @Body() dto: SaveEmployeePermissionsDto,
  ) {
    return this.saveEmployeePermissions(req, employeeId, dto);
  }

  @Patch('employees/:employeeId/status')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_edit')
  @ApiOperation({ summary: 'Toggle user access Active/Inactive and immediately revoke active sessions when deactivated' })
  @ApiParam({ name: 'employeeId', type: Number })
  @ApiResponse({ status: 200, description: 'User access status updated.' })
  async toggleUserAccessStatus(
    @Request() req,
    @Param('employeeId', ParseIntPipe) employeeId: number,
    @Body() dto: ToggleUserAccessStatusDto,
  ) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    const actorUserId = this.getActorUserId(req);
    return this.accessControlService.toggleUserAccessStatus(
      adminId,
      actorUserId,
      employeeId,
      dto.isActive,
    );
  }

  @Get('users')
  @UseGuards(PermissionsGuard)
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_view')
  @ApiOperation({ summary: 'Get paginated list of Active or Inactive configured access users' })
  @ApiResponse({ status: 200, description: 'Returns paginated user access directory list.' })
  async getUsers(@Request() req, @Query() query: GetAccessUsersQueryDto) {
    this.ensureAuthorizedForManagement(req);
    const adminId = this.getAdminId(req);
    return this.accessControlService.getUsersByStatus(adminId, query);
  }
}

/**
 * Compatibility alias controller exposing GET /api/v1/employees?status=ACTIVE
 */
@ApiTags('Employees')
@Controller('employees')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EmployeesAliasController {
  constructor(private readonly accessControlService: AccessControlService) {}

  @Get()
  @RequirePermission('SETTINGS_USER_ACCESS', 'can_view')
  @ApiOperation({ summary: 'List employees filtered by status (e.g. ACTIVE)' })
  async getEmployees(
    @Request() req,
    @Query() query: GetEmployeesDropdownQueryDto,
  ) {
    const adminId = Number(
      req.user?.effectiveAdminId ??
        req.user?.userId ??
        req.user?.id ??
        req.user?.actualUserId,
    );
    return this.accessControlService.getEmployeesDropdown(
      adminId,
      query.status || 'ACTIVE',
      query.search,
    );
  }
}
