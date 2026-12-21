import { INITIAL_PRODUCTS } from '../src/data/mockData';
import { DEFAULT_WHOLESALE_CONFIG } from '../src/config/wholesaleConfig';
import {
  calculateWholesaleOrder,
  getLineTotal,
  getNextTier,
  getTiers,
  getUnitPrice,
} from '../src/utils/wholesalePricing';
import { buildProformaInvoicePdf } from '../src/server/wholesale-pdf';
import {
  checkRateLimit,
  createResumeToken,
  StoredWholesaleInvoice,
  verifyResumeToken,
} from '../src/server/wholesale-repository';
import { handleWholesaleInvoiceRequest } from '../src/functions/wholesale/invoice';

let failed = 0;
function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`[PASS] ${name}`);
  } else {
    console.error(`[FAIL] ${name}${detail ? ` - ${detail}` : ''}`);
    failed++;
  }
}

async function run() {
  console.log('=== WHOLESALE & PROFORMA INVOICE TEST SUITE ===\n');

  const p1 = INITIAL_PRODUCTS[0];
  const p2 = INITIAL_PRODUCTS[1];

  // 1. Tier boundaries
  assert(getUnitPrice(p1, 1).discountPercent === 0, '1. Qty 1 = Retail (0% off)');
  assert(getUnitPrice(p1, 5).discountPercent === 0, '2. Qty 5 = Retail (0% off)');
  assert(getUnitPrice(p1, 6).discountPercent === 10, '3. Qty 6 = Bulk 1 (10% off)');
  assert(getUnitPrice(p1, 12).discountPercent === 15, '4. Qty 12 = Bulk 2 (15% off)');
  assert(getUnitPrice(p1, 25).discountPercent === 20, '5. Qty 25 = Bulk 3 (20% off)');
  assert(getUnitPrice(p1, 50).discountPercent === 25, '6. Qty 50 = Bulk 4 (25% off)');
  assert(getUnitPrice(p1, 100).discountPercent === 30, '7. Qty 100 = Bulk 5 (30% off)');

  // 2. Integer cent math & line total
  const unit6 = getUnitPrice(p1, 6).effectiveUnitCents;
  assert(getLineTotal(p1, 6) === unit6 * 6, '8. Line total equals exact integer unitCents * qty');

  // 3. Next tier nudge
  const nudge = getNextTier(p1, 4);
  assert(nudge !== null && nudge.unitsNeeded === 2 && nudge.discountPercent === 10, '9. Next tier nudge at qty 4 recommends +2 units for 10% off');

  // 4. Whole-cart mix-and-match counting
  const mixed = calculateWholesaleOrder([
    { product: p1, quantity: 3 },
    { product: p2, quantity: 3 },
  ]);
  assert(mixed.totalUnits === 6 && mixed.qualifiesForMoq && mixed.activeDiscountPercent === 10, '10. Whole-cart mix-and-match combines 3+3=6 units into Bulk 1 (10% off)');

  // 5. Margin floor enforcement
  const lowMarginConfig = {
    ...DEFAULT_WHOLESALE_CONFIG,
    productOverrides: {
      [p1.id]: { costCents: Math.round(p1.priceEUR * 100 * 0.85) }, // 85% cost -> max ~5.5% discount at 10% margin floor
    },
  };
  const cappedTiers = getTiers(p1, lowMarginConfig);
  const topTierDiscount = cappedTiers[cappedTiers.length - 1].discountPercent;
  assert(topTierDiscount < 30, '11. Margin floor caps excessive discount on low-margin products', `Got ${topTierDiscount}%`);

  // 6. Resume token signing & expiry
  const validToken = createResumeToken(
    [{ productId: p1.id, quantity: 6, unitPriceCents: unit6 }],
    new Date(Date.now() + 60_000).toISOString()
  );
  const verified = verifyResumeToken(validToken);
  assert(verified.valid && verified.items?.[0].quantity === 6, '12. Valid HMAC resume token verifies cleanly');
  assert(!verifyResumeToken(`${validToken}tampered`).valid, '13. Tampered resume token is rejected');

  const expiredToken = createResumeToken(
    [{ productId: p1.id, quantity: 6, unitPriceCents: unit6 }],
    new Date(Date.now() - 10_000).toISOString()
  );
  const expiredCheck = verifyResumeToken(expiredToken);
  assert(!expiredCheck.valid && expiredCheck.expired === true, '14. Expired resume token is rejected');

  // 7. PDF generation (including 100+ lines pagination check)
  const manyLines = Array.from({ length: 105 }, (_, i) => ({
    ...mixed.lines[0],
    productId: `line-${i}`,
    sku: `SKU-${i}`,
    name: `European Document Specimen Item #${i + 1}`,
  }));
  const sampleInvoice: StoredWholesaleInvoice = {
    id: 'inv_test',
    invoiceNumber: 'PI-20261221-TEST',
    token: validToken,
    status: 'GENERATED',
    lines: manyLines,
    buyer: { name: 'Test Buyer', company: 'Compliance Lab GmbH' },
    retailSubtotalCents: 100000,
    wholesaleSubtotalCents: 90000,
    totalSavingsCents: 10000,
    totalUnits: 105,
    currency: 'EUR',
    qualifiesForFreeBulkShipping: true,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
  };
  const pdfBuf = buildProformaInvoicePdf(sampleInvoice, DEFAULT_WHOLESALE_CONFIG, 'https://eudossier.eu/wholesale?invoice=test');
  assert(pdfBuf.subarray(0, 4).toString() === '%PDF' && pdfBuf.length > 5000, '15. Proforma PDF generates valid multi-page %PDF for 105 lines');

  // 8. API endpoint: noindex header, honeypot rejection, and rate limit
  const apiRes = await handleWholesaleInvoiceRequest(
    { method: 'POST', headers: {} },
    { action: 'download', items: [{ productId: p1.id, quantity: 6 }] }
  );
  assert(
    apiRes.status === 200 && apiRes.headers?.['X-Robots-Tag'] === 'noindex, nofollow',
    '16. Invoice API returns 200 with X-Robots-Tag: noindex, nofollow'
  );

  const honeypotRes = await handleWholesaleInvoiceRequest(
    { method: 'POST', headers: {} },
    { action: 'download', items: [{ productId: p1.id, quantity: 6 }], honeypot: 'bot-filled' }
  );
  assert(honeypotRes.status === 400, '17. Invoice API rejects honeypot-filled submissions');

  // Rate limit check
  const rlKey = `test-rl-${Date.now()}`;
  assert(
    checkRateLimit(rlKey, 2) && checkRateLimit(rlKey, 2) && !checkRateLimit(rlKey, 2),
    '18. Rate limiter blocks requests exceeding hourly limit'
  );

  if (failed > 0) {
    console.error(`\n${failed} test(s) failed.`);
    process.exit(1);
  }
  console.log('\nALL WHOLESALE & PROFORMA INVOICE TESTS PASSED.');
}

run();
