import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { RelayKeyGuard } from '../auth/relay-key.guard.js';
import { SyncBeaconsDto } from './beacons.dto.js';
import { BeaconsService } from './beacons.service.js';

@Controller('beacons')
export class BeaconsController {
  constructor(private readonly beacons: BeaconsService) {}

  /** Relay phones upload the beacon packets they carried out of the disaster area. Safe to retry. */
  @Post('sync')
  @HttpCode(200)
  @UseGuards(RelayKeyGuard)
  sync(@Body() dto: SyncBeaconsDto) {
    return this.beacons.sync(dto);
  }
}
