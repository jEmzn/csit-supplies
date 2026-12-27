import { Module } from '@nestjs/common';
import { PointsController, RedemptionsController, RewardsController } from './points.controller';
import { PointsService } from './points.service';
import { RewardsService } from './rewards.service';

@Module({
  controllers: [PointsController, RewardsController, RedemptionsController],
  providers: [PointsService, RewardsService],
  exports: [PointsService],
})
export class PointsModule {}
