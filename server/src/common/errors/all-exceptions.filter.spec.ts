import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { AppException } from './app.exception';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();
  const map = (e: unknown) => filter.toErrorBody(e);

  it('passes AppException bodies through', () => {
    expect(
      map(
        AppException.insufficientAvailable([
          { materialId: 12, materialName: 'แฟลชไดรฟ์', requestedQty: 1, available: 0 },
        ]),
      ),
    ).toEqual({
      status: 409,
      body: {
        error: {
          code: 'INSUFFICIENT_AVAILABLE',
          message: 'มีวัสดุบางรายการที่ยอดที่เบิกได้ไม่พอ กรุณาปรับจำนวน',
          items: [{ materialId: 12, materialName: 'แฟลชไดรฟ์', requestedQty: 1, available: 0 }],
        },
      },
    });
  });

  it('maps framework exceptions by status', () => {
    expect(map(new NotFoundException('Cannot GET /x'))).toEqual({
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: 'ไม่พบข้อมูล' } },
    });
    expect(map(new ForbiddenException()).body.error.code).toBe('FORBIDDEN');
    expect(map(new BadRequestException()).body.error.code).toBe('VALIDATION_ERROR');
    expect(map(new PayloadTooLargeException()).status).toBe(413);
  });

  it('maps malformed JSON to VALIDATION_ERROR', () => {
    const e = new BadRequestException('Unexpected token } in JSON at position 1');
    expect(map(e).body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง',
    });
    expect(map({ status: 400, type: 'entity.parse.failed' }).body.error.message).toBe(
      'รูปแบบข้อมูล JSON ไม่ถูกต้อง',
    );
  });

  it('hides unexpected errors behind 500 INTERNAL_ERROR', () => {
    expect(map(new Error('db exploded'))).toEqual({
      status: 500,
      body: { error: { code: 'INTERNAL_ERROR', message: 'เกิดข้อผิดพลาด กรุณาลองใหม่' } },
    });
  });

  it('catch() writes the JSON response', () => {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));
    const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) };
    filter.catch(AppException.notFound(), host as never);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({ error: { code: 'NOT_FOUND', message: 'ไม่พบข้อมูล' } });
  });
});
