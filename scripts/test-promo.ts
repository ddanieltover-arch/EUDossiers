import { ACTIVE_SEASONAL_PROMO } from '../src/config/promoConfig';
import { calculateSeasonalPromo, getPromoLifecycleState } from '../src/utils/promoEngine';

let failed = 0;
function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`[PASS] ${name}`);
  } else {
    console.error(`[FAIL] ${name}${detail ? ` - ${detail}` : ''}`);
    failed++;
  }
}

console.log('=== SEASONAL PROMO ENGINE TEST SUITE ===\n');

const activeDate = new Date('2026-12-22T12:00:00+01:00');
const beforeDate = new Date('2026-12-20T12:00:00+01:00');
const afterDate = new Date('2027-01-05T00:00:01+01:00');

// 1. Lifecycle schedule
assert(getPromoLifecycleState(ACTIVE_SEASONAL_PROMO, beforeDate) === 'upcoming', '1. Schedule returns upcoming before startAt');
assert(getPromoLifecycleState(ACTIVE_SEASONAL_PROMO, activeDate) === 'active', '2. Schedule returns active within window');
assert(getPromoLifecycleState(ACTIVE_SEASONAL_PROMO, afterDate) === 'ended', '3. Schedule returns ended after endAt');
assert(
  getPromoLifecycleState({ ...ACTIVE_SEASONAL_PROMO, enabled: false }, activeDate) === 'disabled',
  '4. Global kill switch disables campaign immediately'
);

// 2. Compliance exclusion
const restrictedRes = calculateSeasonalPromo(
  [{ productId: 'doc-001', lineSubtotalCents: 100000 }],
  ACTIVE_SEASONAL_PROMO,
  activeDate
);
assert(
  restrictedRes.eligibleSubtotalCents === 0 && restrictedRes.promoDiscountCents === 0,
  '5. Compliance-restricted products (doc-001) are excluded from automated promo discounts'
);

// 3. Free shipping threshold & Spend & Save on eligible item
const eligibleRes = calculateSeasonalPromo(
  [{ productId: 'doc-999-approved', lineSubtotalCents: 80000, wholesaleDiscountPercent: 0 }],
  ACTIVE_SEASONAL_PROMO,
  activeDate
);
assert(
  eligibleRes.qualifiesForFreeShipping && eligibleRes.promoDiscountPercent === 10 && eligibleRes.promoDiscountCents === 8000,
  '6. €800 eligible order unlocks Free Shipping + 10% Spend & Save (€80 off)'
);

// 4. Max 20% guardrail
const cappedConfig = {
  ...ACTIVE_SEASONAL_PROMO,
  spendTiers: [{ minSpendCents: 50000, discountPercent: 35, label: 'Over Cap' }],
};
const cappedRes = calculateSeasonalPromo(
  [{ productId: 'doc-999-approved', lineSubtotalCents: 100000, wholesaleDiscountPercent: 0 }],
  cappedConfig,
  activeDate
);
assert(cappedRes.promoDiscountPercent === 20, '7. Max 20% discount guardrail caps excessive tier');

// 5. Best-of stacking vs wholesale
const bestOfRes = calculateSeasonalPromo(
  [{ productId: 'doc-999-approved', lineSubtotalCents: 100000, wholesaleDiscountPercent: 15 }],
  ACTIVE_SEASONAL_PROMO,
  activeDate
);
assert(
  bestOfRes.promoDiscountPercent === 0,
  '8. Non-stacking best-of rule suppresses 10% promo when 15% wholesale tier already applies'
);

if (failed > 0) {
  console.error(`\n${failed} test(s) failed.`);
  process.exit(1);
}
console.log('\nALL SEASONAL PROMO ENGINE TESTS PASSED.');
