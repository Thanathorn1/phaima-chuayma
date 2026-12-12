import { Module } from '@nestjs/common';
import { LineMediaController, ReporterMediaController, StaffMediaController } from './media.controller.js';
import { MediaService } from './media.service.js';

@Module({
  controllers: [StaffMediaController, ReporterMediaController, LineMediaController],
  providers: [MediaService],
  exports: [MediaService],
})
export class MediaModule {}
