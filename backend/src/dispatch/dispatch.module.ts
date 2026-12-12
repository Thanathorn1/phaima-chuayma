import { Module } from '@nestjs/common';
import { NotifyService } from '../integrations/notify.service.js';
import { MediaModule } from '../media/media.module.js';
import { RoutingModule } from '../routing/routing.module.js';
import {
  CaseDispatchController,
  CommandController,
  DestinationsController,
  DispatchesController,
  ReportsController,
  TeamCountsController,
} from './dispatch.controller.js';
import { DispatchService } from './dispatch.service.js';
import { PublicController } from './public.controller.js';

@Module({
  imports: [RoutingModule, MediaModule],
  controllers: [
    CommandController,
    TeamCountsController,
    CaseDispatchController,
    DispatchesController,
    DestinationsController,
    ReportsController,
    PublicController,
  ],
  providers: [DispatchService, NotifyService],
  exports: [DispatchService],
})
export class DispatchModule {}
