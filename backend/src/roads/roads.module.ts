import { Module } from '@nestjs/common';
import { RoadsController } from './roads.controller.js';
import { RoadsService } from './roads.service.js';

@Module({
  controllers: [RoadsController],
  providers: [RoadsService],
})
export class RoadsModule {}
