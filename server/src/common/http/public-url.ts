import type { Request } from 'express';
import { appConfig } from '../../config/app.config';

/** Base URL used to turn stored relative paths (e.g. /static/materials/x.jpg) into absolute URLs. */
export function publicBaseUrl(req: Request): string {
  if (appConfig().publicBaseUrl) return appConfig().publicBaseUrl.replace(/\/+$/, '');
  const host = req.get('host') ?? `localhost:${appConfig().port}`;
  return `${req.protocol}://${host}`;
}

export function absoluteUrl(baseUrl: string, path: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
}
