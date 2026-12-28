import { Module } from '@nestjs/common';
import { PointsModule } from '../points/points.module';
import { CourierReviewsController, RequisitionCourierReviewController } from './courier-reviews.controller';
import { CourierReviewsService } from './courier-reviews.service';

@Module({
  imports: [PointsModule],
  controllers: [CourierReviewsController, RequisitionCourierReviewController],
  providers: [CourierReviewsService],
})
export class CourierReviewsModule {}
