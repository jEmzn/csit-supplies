import { Module } from '@nestjs/common';
import { StockModule } from '../stock/stock.module';
import { StockReceiptsController } from './stock-receipts.controller';
import { StockReceiptsService } from './stock-receipts.service';

@Module({ imports: [StockModule], controllers: [StockReceiptsController], providers: [StockReceiptsService] })
export class StockReceiptsModule {}
