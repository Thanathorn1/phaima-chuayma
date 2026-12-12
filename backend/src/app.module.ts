import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminModule } from './admin/admin.module.js';
import { BeaconsModule } from './beacons/beacons.module.js';
import { CamerasModule } from './cameras/cameras.module.js';
import { CasesModule } from './cases/cases.module.js';
import { HazardsModule } from './hazards/hazards.module.js';
import { SupabaseModule } from './supabase/supabase.module.js';
import { DispatchModule } from './dispatch/dispatch.module.js';
import { LineModule } from './line/line.module.js';
import { RoadsModule } from './roads/roads.module.js';
import { TeamModule } from './team/team.module.js';

@Controller('health')
class HealthController {
  @Get()
  health() {
    // `now`: server clock for the unit's 3-minute countdown (phone clocks drift; Date header is not readable cross-origin)
    return { ok: true, now: new Date().toISOString() };
  }
}

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), SupabaseModule, CasesModule, BeaconsModule, HazardsModule, TeamModule, RoadsModule, LineModule, DispatchModule, AdminModule, CamerasModule],
  controllers: [HealthController],
})
export class AppModule {}
