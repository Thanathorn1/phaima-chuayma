import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import type { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentMember } from '../auth/current-member.decorator.js';
import type { Member } from '../types.js';
import { CamerasService } from './cameras.service.js';
import { NEARBY_DEFAULT_M, NEARBY_MAX_M } from './nearby.js';

export class CreateCameraDto {
  @IsString()
  @Length(1, 80)
  name!: string;

  /** https://host[:443|8443|9443]/path-to-a-JPEG-or-PNG-snapshot. Stored encrypted, never returned. */
  @IsString()
  @MaxLength(2048)
  url!: string;

  @IsOptional()
  @IsNumber()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsNumber()
  @IsLongitude()
  lng?: number;
}

export class NearbyQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(50)
  @Max(NEARBY_MAX_M)
  radius_m?: number;
}

/**
 * Cameras around a case, for the กอ.ปภ., unit leaders and crew of the case's centre and any unit on the case.
 * Addresses are never returned; images come from .../snapshot (fetch with the Bearer token, show as a blob URL).
 */
@Controller('cases/:id/nearby-cameras')
@UseGuards(AuthGuard)
export class CaseCamerasController {
  constructor(private readonly cameras: CamerasService) {}

  @Get()
  list(@Param('id', ParseUUIDPipe) id: string, @Query() q: NearbyQuery, @CurrentMember() m: Member) {
    return this.cameras.nearCase(m, id, q.radius_m ?? NEARBY_DEFAULT_M);
  }

  @Get(':cameraId/snapshot')
  async snapshot(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('cameraId', ParseUUIDPipe) cameraId: string,
    @CurrentMember() m: Member,
    @Res({ passthrough: true }) res: Response,
  ) {
    const img = await this.cameras.caseSnapshot(m, id, cameraId);
    res.setHeader('Content-Type', img.contentType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'inline; filename="snapshot"');
    return new StreamableFile(img.body);
  }
}

/** Signed-in staff only. The service scopes every call to the caller's own centre. */
@Controller('cameras')
@UseGuards(AuthGuard)
export class CamerasController {
  constructor(private readonly cameras: CamerasService) {}

  @Get()
  list(@CurrentMember() m: Member) {
    return this.cameras.list(m);
  }

  @Post()
  add(@Body() dto: CreateCameraDto, @CurrentMember() m: Member) {
    return this.cameras.add(m, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member) {
    return this.cameras.remove(m, id);
  }

  /** Fetch with the Bearer token and show as a blob URL: an <img src> can not send the Authorization header. */
  @Get(':id/snapshot')
  async snapshot(@Param('id', ParseUUIDPipe) id: string, @CurrentMember() m: Member, @Res({ passthrough: true }) res: Response) {
    const img = await this.cameras.snapshot(m, id);
    res.setHeader('Content-Type', img.contentType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'inline; filename="snapshot"');
    return new StreamableFile(img.body);
  }
}
