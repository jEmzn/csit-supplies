import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import {
  CreateStockReceiptInput,
  createStockReceiptSchema,
  ListStockReceiptsQuery,
  listStockReceiptsSchema,
} from './stock-receipt.schemas';
import { StockReceiptsService } from './stock-receipts.service';

@Controller('stock-receipts')
@Roles('OFFICER')
export class StockReceiptsController {
  constructor(private readonly receipts: StockReceiptsService) {}

  @Post()
  create(
    @Body(new ZodValidationPipe(createStockReceiptSchema)) body: CreateStockReceiptInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.receipts.create(user, body);
  }

  @Get()
  list(@Query(new ZodValidationPipe(listStockReceiptsSchema)) query: ListStockReceiptsQuery) {
    return this.receipts.list(query);
  }
}
