import { Module } from '@nestjs/common';
import { PointsModule } from '../points/points.module';
import { SupplyReviewsModule } from '../supply-reviews/supply-reviews.module';
import { RequisitionDocumentsService } from './requisition-documents.service';
import { RequisitionSignaturesController } from './requisition-signatures.controller';
import { RequisitionsController } from './requisitions.controller';
import { RequisitionsService } from './requisitions.service';

@Module({
  imports: [SupplyReviewsModule, PointsModule],
  controllers: [RequisitionsController, RequisitionSignaturesController],
  providers: [RequisitionsService, RequisitionDocumentsService],
  exports: [RequisitionsService],
})
export class RequisitionsModule {}
