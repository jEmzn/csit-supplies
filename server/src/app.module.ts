import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { CourierReviewsModule } from './courier-reviews/courier-reviews.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DeliveriesModule } from './deliveries/deliveries.module';
import { MaterialsModule } from './materials/materials.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PointsModule } from './points/points.module';
import { PrismaModule } from './prisma/prisma.module';
import { PurchaseRequestsModule } from './purchase-requests/purchase-requests.module';
import { ReportsModule } from './reports/reports.module';
import { RequisitionsModule } from './requisitions/requisitions.module';
import { StockReceiptsModule } from './stock-receipts/stock-receipts.module';
import { StockModule } from './stock/stock.module';
import { SupplyReviewsModule } from './supply-reviews/supply-reviews.module';

@Module({
  imports: [
    PrismaModule,
    StockModule,
    NotificationsModule,
    AuthModule,
    CatalogModule,
    MaterialsModule,
    RequisitionsModule,
    DeliveriesModule,
    SupplyReviewsModule,
    CourierReviewsModule,
    PointsModule,
    PurchaseRequestsModule,
    StockReceiptsModule,
    ReportsModule,
    DashboardModule,
  ],
})
export class AppModule {}
