import { jsPDF } from 'jspdf';
import { ADDRESS_LINE, CONTACT_EMAIL, DOMAIN, SITE_NAME } from '../brand';
import { WholesaleConfig } from '../config/wholesaleConfig';
import { fromCents } from '../utils/wholesalePricing';
import { StoredWholesaleInvoice } from './wholesale-repository';

function pdfMoney(cents: number): string {
  return `EUR ${fromCents(cents).toFixed(2)}`;
}

function formatDateShort(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Generates a multi-page Proforma Invoice PDF buffer containing ONLY
 * the selected products, tiers, full product attributes, totals, and resume link.
 */
export function buildProformaInvoicePdf(
  invoice: StoredWholesaleInvoice,
  config: WholesaleConfig,
  resumeUrl: string
): Buffer {
  const format = config.invoice.paperSize === 'letter' ? 'letter' : 'a4';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const drawHeader = () => {
    doc.setFillColor(4, 146, 143); // Eudossier teal #04928F
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(SITE_NAME, margin, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${DOMAIN}  |  ${CONTACT_EMAIL}  |  Friedrichstrasse 123, 10117 Berlin, ${ADDRESS_LINE}`, margin, 17.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('PROFORMA INVOICE', pageWidth - margin, 11, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`No: ${invoice.invoiceNumber}`, pageWidth - margin, 17.5, { align: 'right' });

    y = 32;
    doc.setTextColor(30, 41, 59);
  };

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('#', margin + 2, y + 5.3);
    doc.text('Product & Specifications', margin + 9, y + 5.3);
    doc.text('Qty', margin + 108, y + 5.3, { align: 'right' });
    doc.text('Tier', margin + 126, y + 5.3, { align: 'right' });
    doc.text('Unit Price', margin + 153, y + 5.3, { align: 'right' });
    doc.text('Line Total', pageWidth - margin - 2, y + 5.3, { align: 'right' });
    y += 10;
  };

  const ensureSpace = (neededMm: number, withTableHeader = false) => {
    if (y + neededMm > pageHeight - 22) {
      doc.addPage();
      drawHeader();
      if (withTableHeader) drawTableHeader();
    }
  };

  drawHeader();

  // Seller & Buyer metadata row
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Details', margin, y);
  doc.text('Prepared For', margin + contentWidth / 2 + 4, y);
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  const metaLeft = [
    `Issue Date: ${formatDateShort(invoice.createdAt)}`,
    `Valid Until: ${formatDateShort(invoice.expiresAt)}`,
    `Currency: ${invoice.currency}`,
    `Total Units: ${invoice.totalUnits}`,
  ];
  if (config.invoice.taxOrRegNumber) {
    metaLeft.push(`Seller Tax/Reg: ${config.invoice.taxOrRegNumber}`);
  }

  const buyer = invoice.buyer || {};
  const metaRight = [
    buyer.company || buyer.name ? `Buyer: ${[buyer.name, buyer.company].filter(Boolean).join(' - ')}` : 'Buyer: Prospective Wholesale Client',
    buyer.email ? `Email: ${buyer.email}` : null,
    buyer.phone ? `Phone: ${buyer.phone}` : null,
    buyer.address ? `Delivery: ${buyer.address}` : null,
    buyer.taxId ? `Buyer Tax ID: ${buyer.taxId}` : null,
    buyer.poNumber ? `PO Ref: ${buyer.poNumber}` : null,
  ].filter(Boolean) as string[];

  const maxMetaLines = Math.max(metaLeft.length, metaRight.length);
  for (let i = 0; i < maxMetaLines; i++) {
    if (metaLeft[i]) doc.text(metaLeft[i], margin, y);
    if (metaRight[i]) doc.text(metaRight[i], margin + contentWidth / 2 + 4, y);
    y += 4.2;
  }
  y += 4;

  // Table header
  drawTableHeader();

  // Lines (selected products only, qty > 0)
  invoice.lines.forEach((line, idx) => {
    const titleLines = doc.splitTextToSize(line.name, 88);
    const specLine = `${config.invoice.showSku ? `SKU: ${line.sku} | ` : ''}${line.category} | Origin: ${line.originCountry} | Weight: ${line.weightKg}kg | Stock: ${line.availableStock}`;
    const specLines = doc.splitTextToSize(specLine, 88);
    const rowHeight = Math.max(9, titleLines.length * 4 + specLines.length * 3.5 + 3);

    ensureSpace(rowHeight + 2, true);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(idx + 1), margin + 2, y + 3.5);
    doc.text(titleLines, margin + 9, y + 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(specLines, margin + 9, y + 3.5 + titleLines.length * 4);

    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(line.quantity), margin + 108, y + 3.5, { align: 'right' });
    doc.text(`${line.tier.label} (-${line.discountPercent}%)`, margin + 126, y + 3.5, { align: 'right' });
    doc.text(pdfMoney(line.unitPriceCents), margin + 153, y + 3.5, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(pdfMoney(line.lineTotalCents), pageWidth - margin - 2, y + 3.5, { align: 'right' });

    y += rowHeight;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 2;
  });

  // Totals block
  ensureSpace(46, false);
  y += 4;
  const totalsX = pageWidth - margin - 82;
  const drawTotalRow = (label: string, value: string, bold = false, accent = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 8.5);
    doc.setTextColor(accent ? 4 : 30, accent ? 146 : 41, accent ? 143 : 59);
    doc.text(label, totalsX, y);
    doc.text(value, pageWidth - margin - 2, y, { align: 'right' });
    y += bold ? 6 : 4.8;
  };

  drawTotalRow('Retail Subtotal:', pdfMoney(invoice.retailSubtotalCents));
  drawTotalRow('Bulk Tier Savings:', `-${pdfMoney(invoice.totalSavingsCents)}`, false, true);
  drawTotalRow('Wholesale Subtotal:', pdfMoney(invoice.wholesaleSubtotalCents), true);
  drawTotalRow(
    'Estimated Shipping:',
    invoice.qualifiesForFreeBulkShipping ? 'Free (Bulk Tier)' : 'Calculated at checkout'
  );
  drawTotalRow('VAT / Taxes:', 'Calculated at checkout');
  doc.setDrawColor(4, 146, 143);
  doc.line(totalsX, y - 1.5, pageWidth - margin, y - 1.5);
  y += 2.5;
  drawTotalRow(`Grand Total (${invoice.currency}):`, pdfMoney(invoice.wholesaleSubtotalCents), true, true);

  // Resume link & terms
  ensureSpace(34, false);
  y += 4;
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentWidth, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Resume or Checkout Your Selection:', margin + 3, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(4, 146, 143);
  const resumeLines = doc.splitTextToSize(resumeUrl, contentWidth - 6);
  doc.text(resumeLines.slice(0, 2), margin + 3, y + 10);

  doc.setTextColor(100, 116, 139);
  const termsLines = doc.splitTextToSize(config.invoice.termsText, contentWidth - 6);
  doc.text(termsLines.slice(0, 3), margin + 3, y + 17);

  // Page footers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `${SITE_NAME} Proforma Invoice ${invoice.invoiceNumber} — Not a tax receipt`,
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  return Buffer.from(doc.output('arraybuffer'));
}
