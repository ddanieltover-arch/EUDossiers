import crypto from 'crypto';
import { getSql } from './db';
import { DEFAULT_WHOLESALE_CONFIG, WholesaleConfig } from '../config/wholesaleConfig';
import { WholesaleLineCalculation } from '../utils/wholesalePricing';

export type WholesaleInvoiceStatus = 'GENERATED' | 'EMAILED' | 'CONVERTED' | 'EXPIRED';

export interface WholesaleBuyerInfo {
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxId?: string;
  poNumber?: string;
  notes?: string;
}

export interface StoredWholesaleInvoice {
  id: string;
  invoiceNumber: string;
  token: string;
  status: WholesaleInvoiceStatus;
  lines: WholesaleLineCalculation[];
  buyer: WholesaleBuyerInfo;
  retailSubtotalCents: number;
  wholesaleSubtotalCents: number;
  totalSavingsCents: number;
  totalUnits: number;
  currency: string;
  qualifiesForFreeBulkShipping: boolean;
  createdAt: string;
  expiresAt: string;
  emailedTo?: string;
}

const memoryInvoices: StoredWholesaleInvoice[] = [];
let memoryConfig: WholesaleConfig = JSON.parse(JSON.stringify(DEFAULT_WHOLESALE_CONFIG));

const rateLimitBuckets = new Map<string, number[]>();

function getTokenSecret(): string {
  return process.env.WHOLESALE_TOKEN_SECRET || process.env.RESEND_API_KEY || 'eudossier-wholesale-proforma-secret-2026';
}

export function checkRateLimit(key: string, maxPerHour: number): boolean {
  const now = Date.now();
  const oneHourAgo = now - 60 * 60 * 1000;
  const recent = (rateLimitBuckets.get(key) || []).filter((ts) => ts > oneHourAgo);
  if (recent.length >= maxPerHour) {
    rateLimitBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateLimitBuckets.set(key, recent);
  return true;
}

export function createResumeToken(
  items: Array<{ productId: string; quantity: number; unitPriceCents: number }>,
  expiresAtIso: string
): string {
  const payload = Buffer.from(
    JSON.stringify({ items, exp: new Date(expiresAtIso).getTime() })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTokenSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyResumeToken(
  token: string
): { valid: boolean; expired?: boolean; items?: Array<{ productId: string; quantity: number; unitPriceCents: number }> } {
  if (!token || !token.includes('.')) return { valid: false };
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      items?: Array<{ productId: string; quantity: number; unitPriceCents: number }>;
      exp?: number;
    };
    if (!decoded.exp || Date.now() > decoded.exp) {
      return { valid: false, expired: true };
    }
    if (!Array.isArray(decoded.items) || decoded.items.length === 0) {
      return { valid: false };
    }
    return { valid: true, items: decoded.items };
  } catch {
    return { valid: false };
  }
}

async function ensureWholesaleTables(): Promise<boolean> {
  try {
    const sql = getSql();
    await sql`
      CREATE TABLE IF NOT EXISTS wholesale_invoices (
        id TEXT PRIMARY KEY,
        invoice_number TEXT NOT NULL UNIQUE,
        token TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'GENERATED',
        lines_json JSONB NOT NULL,
        buyer_json JSONB NOT NULL DEFAULT '{}'::jsonb,
        retail_subtotal_cents INTEGER NOT NULL,
        wholesale_subtotal_cents INTEGER NOT NULL,
        total_savings_cents INTEGER NOT NULL,
        total_units INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'EUR',
        free_bulk_shipping BOOLEAN NOT NULL DEFAULT FALSE,
        emailed_to TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS wholesale_settings (
        id TEXT PRIMARY KEY,
        config_json JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    return true;
  } catch {
    return false;
  }
}

export async function generateInvoiceNumber(prefix = 'PI'): Promise<string> {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export async function saveWholesaleInvoice(
  invoice: StoredWholesaleInvoice
): Promise<StoredWholesaleInvoice> {
  memoryInvoices.unshift(invoice);
  if (memoryInvoices.length > 200) memoryInvoices.pop();

  const dbOk = await ensureWholesaleTables();
  if (!dbOk) return invoice;

  try {
    const sql = getSql();
    await sql`
      INSERT INTO wholesale_invoices (
        id, invoice_number, token, status, lines_json, buyer_json,
        retail_subtotal_cents, wholesale_subtotal_cents, total_savings_cents,
        total_units, currency, free_bulk_shipping, emailed_to, created_at, expires_at
      ) VALUES (
        ${invoice.id},
        ${invoice.invoiceNumber},
        ${invoice.token},
        ${invoice.status},
        ${JSON.stringify(invoice.lines)}::jsonb,
        ${JSON.stringify(invoice.buyer)}::jsonb,
        ${invoice.retailSubtotalCents},
        ${invoice.wholesaleSubtotalCents},
        ${invoice.totalSavingsCents},
        ${invoice.totalUnits},
        ${invoice.currency},
        ${invoice.qualifiesForFreeBulkShipping},
        ${invoice.emailedTo || null},
        ${invoice.createdAt},
        ${invoice.expiresAt}
      )
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        emailed_to = COALESCE(EXCLUDED.emailed_to, wholesale_invoices.emailed_to)
    `;
  } catch (err) {
    console.warn('Wholesale invoice DB save skipped (fallback active):', err instanceof Error ? err.message : err);
  }
  return invoice;
}

export async function listWholesaleInvoices(): Promise<StoredWholesaleInvoice[]> {
  const dbOk = await ensureWholesaleTables();
  if (dbOk) {
    try {
      const sql = getSql();
      const rows = (await sql`
        SELECT id, invoice_number, token, status, lines_json, buyer_json,
               retail_subtotal_cents, wholesale_subtotal_cents, total_savings_cents,
               total_units, currency, free_bulk_shipping, emailed_to, created_at, expires_at
        FROM wholesale_invoices
        ORDER BY created_at DESC
        LIMIT 100
      `) as Array<Record<string, unknown>>;

      if (rows.length > 0) {
        return rows.map((r) => {
          const expiresAt = new Date(String(r.expires_at)).toISOString();
          const rawStatus = String(r.status) as WholesaleInvoiceStatus;
          const isExpired = rawStatus !== 'CONVERTED' && Date.now() > new Date(expiresAt).getTime();
          return {
            id: String(r.id),
            invoiceNumber: String(r.invoice_number),
            token: String(r.token),
            status: isExpired ? 'EXPIRED' : rawStatus,
            lines: (r.lines_json as WholesaleLineCalculation[]) || [],
            buyer: (r.buyer_json as WholesaleBuyerInfo) || {},
            retailSubtotalCents: Number(r.retail_subtotal_cents),
            wholesaleSubtotalCents: Number(r.wholesale_subtotal_cents),
            totalSavingsCents: Number(r.total_savings_cents),
            totalUnits: Number(r.total_units),
            currency: String(r.currency || 'EUR'),
            qualifiesForFreeBulkShipping: Boolean(r.free_bulk_shipping),
            emailedTo: r.emailed_to ? String(r.emailed_to) : undefined,
            createdAt: new Date(String(r.created_at)).toISOString(),
            expiresAt,
          };
        });
      }
    } catch {
      // Fallback to memory
    }
  }
  return memoryInvoices;
}

export async function getWholesaleConfig(): Promise<WholesaleConfig> {
  const dbOk = await ensureWholesaleTables();
  if (dbOk) {
    try {
      const sql = getSql();
      const rows = (await sql`
        SELECT config_json FROM wholesale_settings WHERE id = 'default' LIMIT 1
      `) as Array<{ config_json?: WholesaleConfig }>;
      if (rows[0]?.config_json) {
        memoryConfig = {
          ...DEFAULT_WHOLESALE_CONFIG,
          ...rows[0].config_json,
          invoice: {
            ...DEFAULT_WHOLESALE_CONFIG.invoice,
            ...(rows[0].config_json.invoice || {}),
          },
        };
      }
    } catch {
      // Fallback
    }
  }
  return memoryConfig;
}

export async function saveWholesaleConfig(
  patch: Partial<WholesaleConfig>
): Promise<WholesaleConfig> {
  const current = await getWholesaleConfig();
  const updated: WholesaleConfig = {
    ...current,
    ...patch,
    invoice: {
      ...current.invoice,
      ...(patch.invoice || {}),
    },
  };
  memoryConfig = updated;

  const dbOk = await ensureWholesaleTables();
  if (dbOk) {
    try {
      const sql = getSql();
      await sql`
        INSERT INTO wholesale_settings (id, config_json, updated_at)
        VALUES ('default', ${JSON.stringify(updated)}::jsonb, NOW())
        ON CONFLICT (id) DO UPDATE SET
          config_json = EXCLUDED.config_json,
          updated_at = NOW()
      `;
    } catch (err) {
      console.warn('Wholesale settings DB save skipped:', err instanceof Error ? err.message : err);
    }
  }
  return updated;
}
