import { Module } from '@nestjs/common';
import { PointsModule } from '../points/points.module';
import { SupplyReviewsController } from './supply-reviews.controller';
import { SupplyReviewsService } from './supply-reviews.service';

@Module({
  imports: [PointsModule],
  controllers: [SupplyReviewsController],
  providers: [SupplyReviewsService],
  exports: [SupplyReviewsService],
})
export class SupplyReviewsModule {}
