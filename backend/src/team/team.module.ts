import { Module } from '@nestjs/common';
import { JoinController, TeamController } from './team.controller.js';
import { TeamService } from './team.service.js';

@Module({
  controllers: [TeamController, JoinController],
  providers: [TeamService],
})
export class TeamModule {}
