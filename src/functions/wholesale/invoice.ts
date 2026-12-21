import crypto from 'crypto';
import { listProducts } from '../../server/products-repository';
import { INITIAL_PRODUCTS } from '../../data/mockData';
import { calculateWholesaleOrder } from '../../utils/wholesalePricing';
import { buildProformaInvoicePdf } from '../../server/wholesale-pdf';
import { sendBrandedEmail } from '../../server/email/mailer';
import { buildProformaInvoiceEmail } from '../../server/email/wholesale-templates';
import { CONTACT_EMAIL, SITE_NAME } from '../../brand';
import {
  checkRateLimit,
  createResumeToken,
  generateInvoiceNumber,
  getWholesaleConfig,
  listWholesaleInvoices,
  saveWholesaleInvoice,
  StoredWholesaleInvoice,
  verifyResumeToken,
  WholesaleBuyerInfo,
} from '../../server/wholesale-repository';
import { readJsonBody, sendApiResult } from '../../server/http';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getBaseOrigin(req: unknown): string {
  const envUrl = process.env.APP_URL;
  if (envUrl) return envUrl.replace(/\/$/, '');
  const headers = (req as { headers?: Record<string, string | string[] | undefined> })?.headers;
  const host = headers?.host;
  if (typeof host === 'string' && host) {
    const proto = host.includes('localhost') || host.includes('127.0.0.1') ? 'http' : 'https';
    return `${proto}://${host}`;
  }
  return 'https://eudossier.eu';
}

function getClientIp(req: unknown): string {
  const headers = (req as { headers?: Record<string, string | string[] | undefined> })?.headers;
  const fwd = headers?.['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  return 'unknown';
}

export async function handleWholesaleInvoiceRequest(req: unknown, rawBody?: unknown) {
  const method = ((req as { method?: string })?.method || 'GET').toUpperCase();
  const noindexHeaders = { 'X-Robots-Tag': 'noindex, nofollow' };

  if (method === 'GET') {
    try {
      const rawUrl = (req as { url?: string })?.url || '';
      const url = new URL(rawUrl, 'http://localhost');
      const token = url.searchParams.get('token');
      const listFlag = url.searchParams.get('list');

      if (listFlag === '1') {
        const invoices = await listWholesaleInvoices();
        return { status: 200, body: { invoices }, headers: noindexHeaders };
      }

      if (!token) {
        return { status: 400, body: { error: 'Missing invoice token' }, headers: noindexHeaders };
      }

      const verified = verifyResumeToken(token);
      if (!verified.valid || !verified.items) {
        return {
          status: verified.expired ? 410 : 400,
          body: {
            error: verified.expired
              ? 'This proforma invoice link has expired. Please create a new selection.'
              : 'Invalid proforma invoice link.',
          },
          headers: noindexHeaders,
        };
      }

      const allProducts = await listProducts().catch(() => INITIAL_PRODUCTS);
      const productMap = new Map(allProducts.map((p) => [p.id, p]));
      const config = await getWholesaleConfig();

      const validItems = verified.items
        .map((it) => {
          const product = productMap.get(it.productId);
          return product ? { product, quantity: it.quantity, previousUnitCents: it.unitPriceCents } : null;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const calc = calculateWholesaleOrder(
        validItems.map((v) => ({ product: v.product, quantity: v.quantity })),
        config
      );

      const priceChanged = calc.lines.some((line) => {
        const prev = validItems.find((v) => v.product.id === line.productId)?.previousUnitCents;
        return prev !== undefined && prev !== line.unitPriceCents;
      });

      return {
        status: 200,
        body: {
          items: validItems.map((v) => ({ productId: v.product.id, quantity: v.quantity })),
          calculation: calc,
          priceChanged,
          stockChanged: calc.hasStockIssues,
        },
        headers: noindexHeaders,
      };
    } catch (err) {
      return {
        status: 500,
        body: { error: err instanceof Error ? err.message : 'Server error' },
        headers: noindexHeaders,
      };
    }
  }

  if (method !== 'POST') {
    return { status: 405, body: { error: 'Method Not Allowed' }, headers: noindexHeaders };
  }

  try {
    const body = (await readJsonBody(req, rawBody)) as Record<string, unknown>;

    // Honeypot check
    if (typeof body.honeypot === 'string' && body.honeypot.trim().length > 0) {
      return { status: 400, body: { error: 'Invalid submission' }, headers: noindexHeaders };
    }

    const action = body.action === 'email' ? 'email' : 'download';
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const requestedItems = rawItems
      .map((it) => ({
        productId: String((it as { productId?: string })?.productId || ''),
        quantity: Math.floor(Number((it as { quantity?: number })?.quantity || 0)),
      }))
      .filter((it) => it.productId && Number.isFinite(it.quantity) && it.quantity > 0);

    if (requestedItems.length === 0) {
      return {
        status: 400,
        body: { error: 'Select at least one product with quantity above zero.' },
        headers: noindexHeaders,
      };
    }

    const config = await getWholesaleConfig();
    if (!config.enabled || !config.invoice.enabled) {
      return { status: 403, body: { error: 'Wholesale proforma invoices are currently disabled.' }, headers: noindexHeaders };
    }

    const allProducts = await listProducts().catch(() => INITIAL_PRODUCTS);
    const productMap = new Map(allProducts.map((p) => [p.id, p]));

    const resolvedItems: Array<{ product: (typeof allProducts)[number]; quantity: number }> = [];
    for (const reqItem of requestedItems) {
      const product = productMap.get(reqItem.productId);
      if (!product) {
        return { status: 404, body: { error: `Unknown product: ${reqItem.productId}` }, headers: noindexHeaders };
      }
      resolvedItems.push({ product, quantity: reqItem.quantity });
    }

    // Server-side pricing computation (never trusts client prices)
    const calc = calculateWholesaleOrder(resolvedItems, config);

    if (!calc.qualifiesForMoq) {
      return {
        status: 400,
        body: { error: `Minimum wholesale order quantity is ${config.globalMoq} units.` },
        headers: noindexHeaders,
      };
    }

    if (calc.hasStockIssues) {
      return {
        status: 400,
        body: { error: 'One or more selected products exceed available stock.' },
        headers: noindexHeaders,
      };
    }

    const buyerInput = (body.buyer || {}) as WholesaleBuyerInfo;
    const buyer: WholesaleBuyerInfo = {
      name: buyerInput.name ? String(buyerInput.name).slice(0, 120) : undefined,
      company: buyerInput.company ? String(buyerInput.company).slice(0, 120) : undefined,
      email: buyerInput.email ? String(buyerInput.email).trim().slice(0, 160) : undefined,
      phone: buyerInput.phone ? String(buyerInput.phone).slice(0, 40) : undefined,
      address: buyerInput.address ? String(buyerInput.address).slice(0, 240) : undefined,
      taxId: buyerInput.taxId ? String(buyerInput.taxId).slice(0, 60) : undefined,
      poNumber: buyerInput.poNumber ? String(buyerInput.poNumber).slice(0, 60) : undefined,
      notes: buyerInput.notes ? String(buyerInput.notes).slice(0, 500) : undefined,
    };

    if (action === 'email') {
      const targetEmail = String(buyer.email || body.email || '').trim();
      if (!EMAIL_REGEX.test(targetEmail) || /[\r\n]/.test(targetEmail)) {
        return { status: 400, body: { error: 'Please provide a valid email address.' }, headers: noindexHeaders };
      }

      const ip = getClientIp(req);
      const maxPerHour = config.invoice.rateLimitPerHour || 3;
      if (!checkRateLimit(`inv-ip:${ip}`, maxPerHour) || !checkRateLimit(`inv-email:${targetEmail.toLowerCase()}`, maxPerHour)) {
        return {
          status: 429,
          body: { error: `Rate limit reached (${maxPerHour} invoice emails per hour). Please try again later.` },
          headers: noindexHeaders,
        };
      }
      buyer.email = targetEmail;
    }

    const createdAt = new Date().toISOString();
    const expiresAt = new Date(
      Date.now() + (config.invoice.validityDays || 7) * 24 * 60 * 60 * 1000
    ).toISOString();
    const invoiceNumber = await generateInvoiceNumber(config.invoice.prefix || 'PI');
    const token = createResumeToken(
      calc.lines.map((l) => ({
        productId: l.productId,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
      })),
      expiresAt
    );

    const invoice: StoredWholesaleInvoice = {
      id: `inv_${crypto.randomUUID()}`,
      invoiceNumber,
      token,
      status: action === 'email' ? 'EMAILED' : 'GENERATED',
      lines: calc.lines,
      buyer,
      retailSubtotalCents: calc.retailSubtotalCents,
      wholesaleSubtotalCents: calc.wholesaleSubtotalCents,
      totalSavingsCents: calc.totalSavingsCents,
      totalUnits: calc.totalUnits,
      currency: 'EUR',
      qualifiesForFreeBulkShipping: calc.qualifiesForFreeBulkShipping,
      createdAt,
      expiresAt,
      emailedTo: action === 'email' ? buyer.email : undefined,
    };

    await saveWholesaleInvoice(invoice);

    const origin = getBaseOrigin(req);
    const resumeUrl = `${origin}/wholesale?invoice=${encodeURIComponent(token)}`;
    const pdfBuffer = buildProformaInvoicePdf(invoice, config, resumeUrl);
    const dateStamp = createdAt.slice(0, 10);
    const filename = `Invoice-${SITE_NAME}-${invoiceNumber}-${dateStamp}.pdf`;

    if (action === 'email' && buyer.email) {
      const emailContent = buildProformaInvoiceEmail(invoice, resumeUrl);
      const sendResultEmail = await sendBrandedEmail({
        to: buyer.email,
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
        attachments: [{ filename, content: pdfBuffer }],
      });

      if (!sendResultEmail.ok) {
        return {
          status: 502,
          body: { error: sendResultEmail.error || 'Failed to send invoice email.' },
          headers: noindexHeaders,
        };
      }

      // Optional store lead copy when buyer opted in
      if (body.sendCopyToStore === true) {
        await sendBrandedEmail({
          to: process.env.ADMIN_NOTIFY_EMAIL || CONTACT_EMAIL,
          subject: `[Wholesale Lead] Proforma ${invoiceNumber} requested by ${buyer.email}`,
          html: `<p>A buyer requested a copy of Proforma Invoice <strong>${invoiceNumber}</strong>.</p><p>Buyer Email: ${buyer.email}<br/>Name: ${buyer.name || 'N/A'}<br/>Total Units: ${invoice.totalUnits}<br/>Notes: ${buyer.notes || 'None'}</p>`,
          text: `Wholesale Lead ${invoiceNumber} from ${buyer.email}. Units: ${invoice.totalUnits}.`,
        }).catch(() => {});
      }

      return {
        status: 200,
        body: {
          success: true,
          invoiceNumber,
          emailedTo: buyer.email,
          expiresAt,
          resumeUrl,
        },
        headers: noindexHeaders,
      };
    }

    return {
      status: 200,
      body: {
        success: true,
        invoiceNumber,
        filename,
        pdfBase64: pdfBuffer.toString('base64'),
        expiresAt,
        resumeUrl,
      },
      headers: noindexHeaders,
    };
  } catch (err) {
    return {
      status: 500,
      body: { error: err instanceof Error ? err.message : 'Server error' },
      headers: noindexHeaders,
    };
  }
}

export default async function handler(req: unknown, res?: unknown) {
  const result = await handleWholesaleInvoiceRequest(req, (req as { body?: unknown })?.body);
  return sendApiResult(res, result);
}
