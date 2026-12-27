import { Module } from '@nestjs/common';
import { SupplyReviewsController } from './supply-reviews.controller';
import { SupplyReviewsService } from './supply-reviews.service';

@Module({
  controllers: [SupplyReviewsController],
  providers: [SupplyReviewsService],
  exports: [SupplyReviewsService],
})
export class SupplyReviewsModule {}
