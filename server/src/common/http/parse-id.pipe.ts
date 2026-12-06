import { PipeTransform } from '@nestjs/common';
import { AppException } from '../errors/app.exception';

/** Path `{id}` must be a positive integer; anything else cannot exist -> 404 NOT_FOUND. */
export class ParseIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^\d+$/.test(value)) throw AppException.notFound();
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id < 1) throw AppException.notFound();
    return id;
  }
}
