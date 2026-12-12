import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AddAdminUserDto, UpdateAdminUserDto } from './admin.dto.js';
import { SuperAdminGuard, type AdminRequest } from './admin.guard.js';
import { AdminService } from './admin.service.js';

/** Dev-team page: centres, units and every account. Super admin only (SuperAdminGuard, on the server). API 8e. */
@Controller('admin')
@UseGuards(SuperAdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  /** 200 {super_admin:true} for a super admin; anyone else gets 403 NOT_SUPER_ADMIN from the guard */
  @Get('me')
  me(@Req() req: AdminRequest) {
    return { super_admin: true, id: req.adminUserId };
  }

  @Get('centers')
  centers() {
    return this.admin.centers();
  }

  @Get('users')
  users() {
    return this.admin.users();
  }

  @Post('users')
  add(@Body() dto: AddAdminUserDto, @Req() req: AdminRequest) {
    return this.admin.add(dto, req.adminUserId);
  }

  @Patch('users/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAdminUserDto, @Req() req: AdminRequest) {
    return this.admin.update(id, dto, req.adminUserId);
  }

  @Delete('users/:id')
  @HttpCode(200)
  remove(@Param('id', ParseUUIDPipe) id: string, @Req() req: AdminRequest) {
    return this.admin.remove(id, req.adminUserId);
  }
}
