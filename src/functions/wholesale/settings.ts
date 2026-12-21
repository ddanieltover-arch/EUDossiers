import { getWholesaleConfig, saveWholesaleConfig } from '../../server/wholesale-repository';
import { readJsonBody, sendApiResult } from '../../server/http';

export async function handleWholesaleSettingsRequest(req: unknown, rawBody?: unknown) {
  const method = ((req as { method?: string })?.method || 'GET').toUpperCase();

  try {
    if (method === 'GET') {
      const config = await getWholesaleConfig();
      return { status: 200, body: { config } };
    }

    if (method === 'PATCH' || method === 'PUT') {
      const body = (await readJsonBody(req, rawBody)) as Record<string, unknown>;
      const updated = await saveWholesaleConfig(body);
      return { status: 200, body: { config: updated } };
    }

    return { status: 405, body: { error: 'Method Not Allowed' } };
  } catch (err) {
    return { status: 500, body: { error: err instanceof Error ? err.message : 'Server error' } };
  }
}

export default async function handler(req: unknown, res?: unknown) {
  const result = await handleWholesaleSettingsRequest(req, (req as { body?: unknown })?.body);
  return sendApiResult(res, result);
}
