import { Module } from '@nestjs/common';
import { CamerasController, CaseCamerasController } from './cameras.controller.js';
import { CamerasService } from './cameras.service.js';

@Module({
  controllers: [CamerasController, CaseCamerasController],
  providers: [CamerasService],
})
export class CamerasModule {}
