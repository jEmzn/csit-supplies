import { PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { AppException, FieldError } from '../errors/app.exception';
import './zod-setup';

/** ['items', 0, 'requestedQty'] -> "items[0].requestedQty" (format used by the contract). */
export function formatPath(path: ReadonlyArray<PropertyKey>): string {
  let out = '';
  for (const seg of path) {
    if (typeof seg === 'number') out += `[${seg}]`;
    else out += out ? `.${String(seg)}` : String(seg);
  }
  return out || 'body';
}

export function zodIssuesToDetails(error: z.ZodError): FieldError[] {
  return error.issues.map((iss) => ({ field: formatPath(iss.path), message: iss.message }));
}

/** Parse a value with a schema, throwing the contract's 400 VALIDATION_ERROR on failure. */
export function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw AppException.validation(zodIssuesToDetails(result.error));
  return result.data;
}

/** Nest pipe wrapper: `@Body(new ZodValidationPipe(schema))`. */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    return parseOrThrow(this.schema, value);
  }
}
