import { CONTACT_EMAIL, LEGAL_FOOTER, SITE_NAME } from '../../brand';
import { fromCents } from '../../utils/wholesalePricing';
import { StoredWholesaleInvoice } from '../wholesale-repository';
import { EMAIL_BRAND } from './config';
import { escapeHtml } from './templates';

export function buildProformaInvoiceEmail(
  invoice: StoredWholesaleInvoice,
  resumeUrl: string
): { subject: string; html: string; text: string } {
  const subject = `Your proforma invoice ${invoice.invoiceNumber} from ${SITE_NAME}`;
  const validDate = new Date(invoice.expiresAt).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const rowsHtml = invoice.lines
    .map(
      (l) => `
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid ${EMAIL_BRAND.border};font-size:13px;">
          <strong>${escapeHtml(l.name)}</strong><br/>
          <span style="color:${EMAIL_BRAND.muted};font-size:11px;">SKU: ${escapeHtml(l.sku)} · ${escapeHtml(l.tier.label)} (-${l.discountPercent}%)</span>
        </td>
        <td style="padding:8px 10px;border-bottom:1px solid ${EMAIL_BRAND.border};text-align:right;font-size:13px;">${l.quantity}</td>
        <td style="padding:8px 10px;border-bottom:1px solid ${EMAIL_BRAND.border};text-align:right;font-size:13px;">€${fromCents(l.unitPriceCents).toFixed(2)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid ${EMAIL_BRAND.border};text-align:right;font-size:13px;font-weight:700;">€${fromCents(l.lineTotalCents).toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:${EMAIL_BRAND.paper};font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:${EMAIL_BRAND.ink};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:${EMAIL_BRAND.white};border:1px solid ${EMAIL_BRAND.border};border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:${EMAIL_BRAND.tealDark};padding:22px 28px;color:#fff;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;opacity:.85;">${escapeHtml(SITE_NAME)} Wholesale</div>
        <h1 style="margin:6px 0 0;font-size:20px;">Proforma Invoice ${escapeHtml(invoice.invoiceNumber)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <p style="margin:0 0 14px;font-size:14px;line-height:1.5;">
          Thank you for your wholesale selection. Your PDF Proforma Invoice is attached to this email and remains valid until <strong>${escapeHtml(validDate)}</strong>.
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:16px 0;">
          <thead>
            <tr style="background:#f8fafc;">
              <th style="padding:8px 10px;text-align:left;font-size:11px;color:${EMAIL_BRAND.muted};text-transform:uppercase;">Item</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:${EMAIL_BRAND.muted};text-transform:uppercase;">Qty</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:${EMAIL_BRAND.muted};text-transform:uppercase;">Unit</th>
              <th style="padding:8px 10px;text-align:right;font-size:11px;color:${EMAIL_BRAND.muted};text-transform:uppercase;">Total</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="background:#f8fafc;border-radius:8px;padding:14px 16px;margin:16px 0;font-size:13px;">
          <div>Retail Subtotal: <strong>€${fromCents(invoice.retailSubtotalCents).toFixed(2)}</strong></div>
          <div style="color:${EMAIL_BRAND.tealDark};">Bulk Tier Savings: <strong>-€${fromCents(invoice.totalSavingsCents).toFixed(2)}</strong></div>
          <div style="font-size:16px;margin-top:6px;">Grand Total (EUR): <strong>€${fromCents(invoice.wholesaleSubtotalCents).toFixed(2)}</strong></div>
        </div>
        <p style="margin:18px 0;">
          <a href="${escapeHtml(resumeUrl)}" style="display:inline-block;background:${EMAIL_BRAND.tealDark};color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:8px;">
            Resume Your Wholesale Order
          </a>
        </p>
        <p style="margin:14px 0 0;font-size:12px;color:${EMAIL_BRAND.muted};">
          Note: This Proforma Invoice is a price quotation and order summary — not a receipt or tax invoice. Questions? Contact ${escapeHtml(CONTACT_EMAIL)}.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 28px;background:#f8fafc;border-top:1px solid ${EMAIL_BRAND.border};font-size:11px;color:${EMAIL_BRAND.muted};">
        ${escapeHtml(LEGAL_FOOTER)}
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `${SITE_NAME} Proforma Invoice ${invoice.invoiceNumber}`,
    `Valid until: ${validDate}`,
    '',
    ...invoice.lines.map(
      (l) => `- ${l.name} (${l.sku}) x${l.quantity} @ EUR ${fromCents(l.unitPriceCents).toFixed(2)} = EUR ${fromCents(l.lineTotalCents).toFixed(2)}`
    ),
    '',
    `Bulk Savings: -EUR ${fromCents(invoice.totalSavingsCents).toFixed(2)}`,
    `Grand Total: EUR ${fromCents(invoice.wholesaleSubtotalCents).toFixed(2)}`,
    `Resume order: ${resumeUrl}`,
  ].join('\n');

  return { subject, html, text };
}
