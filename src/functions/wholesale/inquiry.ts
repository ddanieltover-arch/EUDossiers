import { notifyContactMessage } from '../../server/email/notifications';
import { checkRateLimit } from '../../server/wholesale-repository';
import { readJsonBody, sendApiResult } from '../../server/http';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function handleWholesaleInquiryRequest(req: unknown, rawBody?: unknown) {
  const method = ((req as { method?: string })?.method || 'POST').toUpperCase();
  if (method !== 'POST') {
    return { status: 405, body: { error: 'Method Not Allowed' } };
  }

  try {
    const body = (await readJsonBody(req, rawBody)) as Record<string, unknown>;

    // Honeypot
    if (typeof body.honeypot === 'string' && body.honeypot.trim().length > 0) {
      return { status: 400, body: { error: 'Invalid submission' } };
    }

    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();
    const productInterest = String(body.productInterest || 'Wholesale / Bulk Catalogue').trim();
    const estimatedQty = String(body.estimatedQuantity || '').trim();
    const message = String(body.message || '').trim();

    if (!name || !EMAIL_REGEX.test(email) || !message) {
      return { status: 400, body: { error: 'Name, valid email, and message are required.' } };
    }

    if (!checkRateLimit(`inquiry:${email.toLowerCase()}`, 5)) {
      return { status: 429, body: { error: 'Too many inquiries submitted. Please try again later.' } };
    }

    const formattedMessage = [
      `[WHOLESALE LARGE-ORDER INQUIRY]`,
      `Product Interest: ${productInterest}`,
      estimatedQty ? `Estimated Quantity: ${estimatedQty}` : null,
      phone ? `Phone / WhatsApp: ${phone}` : null,
      '',
      message,
    ]
      .filter(Boolean)
      .join('\n');

    await notifyContactMessage({
      name,
      email,
      subject: 'quote',
      message: formattedMessage,
    });

    return { status: 201, body: { success: true } };
  } catch (err) {
    return { status: 500, body: { error: err instanceof Error ? err.message : 'Server error' } };
  }
}

export default async function handler(req: unknown, res?: unknown) {
  const result = await handleWholesaleInquiryRequest(req, (req as { body?: unknown })?.body);
  return sendApiResult(res, result);
}
