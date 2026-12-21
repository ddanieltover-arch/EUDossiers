import fs from 'fs';
import { INITIAL_PRODUCTS } from '../src/data/mockData';
import {
  applyPriceCutToData,
  computePriceCutPreview,
  PriceCutConfig,
  rollbackPriceCutData,
} from './prices/cut-engine';

let failed = 0;
function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`[PASS] ${name}`);
  } else {
    console.error(`[FAIL] ${name}${detail ? ` - ${detail}` : ''}`);
    failed++;
  }
}

console.log('=== CATALOG PRICE CUT ENGINE TEST SUITE ===\n');

const config = JSON.parse(fs.readFileSync('seo/price-cut.config.json', 'utf-8')) as PriceCutConfig;

// 1. Determinism
const run1 = computePriceCutPreview(INITIAL_PRODUCTS, config);
const run2 = computePriceCutPreview(INITIAL_PRODUCTS, config);
assert(
  JSON.stringify(run1) === JSON.stringify(run2),
  '1. Seeded price cut is 100% deterministic across repeated runs'
);

// 2. Range check (every adjusted item in [10%, 15%])
const allInRange = run1.every(
  (r) => r.status === 'SKIPPED' || (r.effectivePercent >= 9.9 && r.effectivePercent <= 15.1)
);
assert(allInRange, '2. All 28 adjusted products remain inside 10%–15% effective range after smart rounding');

// 3. Margin floor enforcement
const tightMarginCfg: PriceCutConfig = {
  ...config,
  assumedCostRatio: 0.85, // 15% base margin -> cannot cut 10% without breaching 10% margin floor
  marginFloorPercent: 10,
};
const tightRows = computePriceCutPreview(INITIAL_PRODUCTS, tightMarginCfg);
assert(
  tightRows.every((r) => r.status === 'SKIPPED'),
  '3. Margin floor skips products when cut would breach 10% net margin floor'
);

// 4. Idempotency (running apply twice never cuts twice)
const firstApply = applyPriceCutToData(INITIAL_PRODUCTS, config, []);
const secondApply = applyPriceCutToData(firstApply.updatedProducts, config, firstApply.newAdjustments);
assert(
  secondApply.newAdjustments.length === 0 &&
    JSON.stringify(firstApply.updatedProducts) === JSON.stringify(secondApply.updatedProducts),
  '4. Idempotency check: second apply does not re-cut already adjusted products'
);

// 5. Rollback restores exact original prices
const rolledBack = rollbackPriceCutData(
  firstApply.updatedProducts,
  firstApply.newAdjustments,
  firstApply.adjustmentId
);
const exactRestore = rolledBack.every(
  (p, idx) => p.priceEUR === INITIAL_PRODUCTS[idx].priceEUR
);
assert(exactRestore, '5. Rollback restores every product to its exact original EUR price');

if (failed > 0) {
  console.error(`\n${failed} test(s) failed.`);
  process.exit(1);
}
console.log('\nALL CATALOG PRICE CUT ENGINE TESTS PASSED.');
