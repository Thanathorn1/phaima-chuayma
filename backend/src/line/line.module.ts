import { Module } from '@nestjs/common';
import { ClassifyService } from '../integrations/classify.service.js';
import { FollowupsController, LatestCaseController, LineDraftsController } from './line.controller.js';
import { LineService } from './line.service.js';

@Module({
  controllers: [LineDraftsController, FollowupsController, LatestCaseController],
  providers: [LineService, ClassifyService],
})
export class LineModule {}
