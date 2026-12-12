import { Module } from '@nestjs/common';
import { ClassifyService } from '../integrations/classify.service.js';
import { GeocodeService } from '../integrations/geocode.service.js';
import { NotifyService } from '../integrations/notify.service.js';
import { DispatchModule } from '../dispatch/dispatch.module.js';
import { RoutingModule } from '../routing/routing.module.js';
import { BackupRequestsController, CasesController } from './cases.controller.js';
import { CasesService } from './cases.service.js';

@Module({
  imports: [RoutingModule, DispatchModule],
  controllers: [CasesController, BackupRequestsController],
  providers: [CasesService, ClassifyService, NotifyService, GeocodeService],
})
export class CasesModule {}
