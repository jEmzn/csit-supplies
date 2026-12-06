export interface AppConfig {
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigins: string[];
  publicBaseUrl: string;
}

/** Read configuration from the environment (loaded from .env by main.ts). */
export function appConfig(): AppConfig {
  return {
    port: Number(process.env.PORT ?? 3000) || 3000,
    jwtSecret: process.env.JWT_SECRET || 'change-me-demo-secret',
    jwtExpiresIn: '8h',
    corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    publicBaseUrl: process.env.PUBLIC_BASE_URL?.trim() ?? '',
  };
}
