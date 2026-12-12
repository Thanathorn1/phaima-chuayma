import { Module } from '@nestjs/common';
import { GeocodeService } from '../integrations/geocode.service.js';
import { BeaconsController } from './beacons.controller.js';
import { BeaconsService } from './beacons.service.js';

@Module({
  controllers: [BeaconsController],
  providers: [BeaconsService, GeocodeService],
})
export class BeaconsModule {}
