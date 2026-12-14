import { getConfigStatus } from '@/server/config';

/**
 * Liveness plus a configuration check. The `config` flags only say whether each group of settings
 * is present and well-formed. No values are ever returned.
 */
export function GET() {
  const config = getConfigStatus();
  return Response.json({
    status: 'ok',
    provider: 'google_drive',
    config,
    ready: Object.values(config).every(Boolean),
    timestamp: new Date().toISOString(),
  });
}
