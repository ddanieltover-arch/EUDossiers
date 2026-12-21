import crypto from 'crypto';
import fs from 'fs';
import { INITIAL_PRODUCTS } from '../../src/data/mockData';
import { Product } from '../../src/types';

export interface PriceCutConfig {
  mode: 'permanent' | 'scheduled';
  minPercent: number;
  maxPercent: number;
  stepPercent: number;
  distribution: 'uniform' | 'marginWeighted';
  seed: string;
  marginFloorPercent: number;
  assumedCostRatio: number;
  rounding: {
    strategy: string;
    endings: string[];
    increment: number;
  };
  onSaleProducts: 'adjustBoth' | 'skip';
  groupBy: 'id' | 'category';
  excludeCategories: string[];
  excludeProducts: string[];
  minimumPrice: number;
  showPriceDropBadge: boolean;
  showStrikethrough: boolean;
}

export interface PriceCutPreviewRow {
  productId: string;
  sku: string;
  name: string;
  category: string;
  oldPriceCents: number;
  targetPercent: number;
  newPriceCents: number;
  effectivePercent: number;
  estMarginBeforePercent: number;
  estMarginAfterPercent: number;
  status: 'ADJUST' | 'MARGIN_LIMITED' | 'SKIPPED';
  reason: string;
}

export interface PriceAdjustmentRecord {
  adjustmentId: string;
  productId: string;
  sku: string;
  currency: 'EUR';
  originalPriceCents: number;
  originalCompareAtCents?: number;
  percent: number;
  newPriceCents: number;
  effectivePercent: number;
  appliedAt: string;
  mode: string;
  seed: string;
}

export function deterministicUnitFloat(seed: string, groupKey: string): number {
  const hashHex = crypto.createHash('sha256').update(`${seed}::${groupKey}`).digest('hex');
  const intVal = parseInt(hashHex.slice(0, 12), 16);
  return intVal / 0xffffffffffff;
}

export function pickDeterministicPercent(config: PriceCutConfig, groupKey: string): number {
  const u = deterministicUnitFloat(config.seed, groupKey);
  const steps = Math.round((u * (config.maxPercent - config.minPercent)) / config.stepPercent);
  const raw = config.minPercent + steps * config.stepPercent;
  return Math.min(config.maxPercent, Math.max(config.minPercent, Math.round(raw * 10) / 10));
}

export function smartRoundCents(
  rawCents: number,
  oldCents: number,
  config: PriceCutConfig
): number {
  const minAllowedCents = Math.floor(oldCents * (1 - config.maxPercent / 100));
  const maxAllowedCents = Math.ceil(oldCents * (1 - config.minPercent / 100));

  const euros = Math.floor(rawCents / 100);
  const candidates: number[] = [rawCents];
  for (const ending of config.rounding.endings || []) {
    const centsPart = Math.round(parseFloat(ending) * 100);
    for (const offset of [-1, 0, 1]) {
      const c = (euros + offset) * 100 + centsPart;
      if (c >= config.minimumPrice * 100 && c >= minAllowedCents && c <= maxAllowedCents) {
        candidates.push(c);
      }
    }
  }

  let best = rawCents;
  let bestDist = Infinity;
  for (const c of candidates) {
    if (c >= minAllowedCents && c <= maxAllowedCents) {
      const d = Math.abs(c - rawCents);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
  }
  return Math.max(config.minimumPrice * 100, best);
}

export function computePriceCutPreview(
  products: Product[],
  config: PriceCutConfig
): PriceCutPreviewRow[] {
  return products.map((p) => {
    const oldPriceCents = Math.round(p.priceEUR * 100);
    if (
      oldPriceCents <= 0 ||
      config.excludeProducts.includes(p.id) ||
      config.excludeCategories.includes(p.category)
    ) {
      return {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        oldPriceCents,
        targetPercent: 0,
        newPriceCents: oldPriceCents,
        effectivePercent: 0,
        estMarginBeforePercent: 0,
        estMarginAfterPercent: 0,
        status: 'SKIPPED',
        reason: 'Excluded by config or invalid price',
      };
    }

    const groupKey = config.groupBy === 'category' ? p.category : p.id;
    let targetPercent = pickDeterministicPercent(config, groupKey);

    const estCostCents = Math.round(oldPriceCents * (config.assumedCostRatio || 0.55));
    const estMarginBeforePercent = Math.round(((oldPriceCents - estCostCents) / oldPriceCents) * 1000) / 10;

    // Margin floor check
    const minMarginPriceCents = Math.ceil(estCostCents / (1 - config.marginFloorPercent / 100));
    let rawNewCents = Math.round((oldPriceCents * (100 - targetPercent)) / 100);
    let status: PriceCutPreviewRow['status'] = 'ADJUST';
    let reason = 'Deterministic seeded reduction';

    if (rawNewCents < minMarginPriceCents) {
      const maxSafePercent = Math.floor(((oldPriceCents - minMarginPriceCents) / oldPriceCents) * 1000) / 10;
      if (maxSafePercent < config.minPercent) {
        return {
          productId: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category,
          oldPriceCents,
          targetPercent: 0,
          newPriceCents: oldPriceCents,
          effectivePercent: 0,
          estMarginBeforePercent,
          estMarginAfterPercent: estMarginBeforePercent,
          status: 'SKIPPED',
          reason: `Below ${config.marginFloorPercent}% margin floor`,
        };
      }
      targetPercent = maxSafePercent;
      rawNewCents = minMarginPriceCents;
      status = 'MARGIN_LIMITED';
      reason = `Capped at ${config.marginFloorPercent}% margin floor`;
    }

    const newPriceCents = smartRoundCents(rawNewCents, oldPriceCents, config);
    const effectivePercent = Math.round(((oldPriceCents - newPriceCents) / oldPriceCents) * 1000) / 10;
    const estMarginAfterPercent = Math.round(((newPriceCents - estCostCents) / newPriceCents) * 1000) / 10;

    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      oldPriceCents,
      targetPercent,
      newPriceCents,
      effectivePercent,
      estMarginBeforePercent,
      estMarginAfterPercent,
      status,
      reason,
    };
  });
}

export function writeDryRunCsv(rows: PriceCutPreviewRow[], dateStamp = new Date().toISOString().slice(0, 10)): string {
  const outPath = `seo/price-cut-preview-${dateStamp}.csv`;
  const headers = [
    'Product ID',
    'SKU',
    'Name',
    'Category',
    'Old EUR',
    'Target %',
    'New EUR',
    'Effective %',
    'Est Margin Before %',
    'Est Margin After %',
    'Status',
    'Reason',
  ];
  const lines = rows.map((r) =>
    [
      r.productId,
      `"${r.sku}"`,
      `"${r.name.replace(/"/g, '""')}"`,
      `"${r.category}"`,
      (r.oldPriceCents / 100).toFixed(2),
      r.targetPercent.toFixed(1),
      (r.newPriceCents / 100).toFixed(2),
      r.effectivePercent.toFixed(1),
      r.estMarginBeforePercent.toFixed(1),
      r.estMarginAfterPercent.toFixed(1),
      r.status,
      `"${r.reason}"`,
    ].join(',')
  );
  fs.writeFileSync(outPath, [headers.join(','), ...lines].join('\n'));
  return outPath;
}

export function applyPriceCutToData(
  products: Product[],
  config: PriceCutConfig,
  existingAdjustments: PriceAdjustmentRecord[]
): { updatedProducts: Product[]; newAdjustments: PriceAdjustmentRecord[]; adjustmentId: string } {
  const alreadyAdjustedIds = new Set(existingAdjustments.map((a) => a.productId));
  const adjustmentId = `cut-${Date.now().toString(36)}`;
  const preview = computePriceCutPreview(products, config);
  const previewMap = new Map(preview.map((r) => [r.productId, r]));
  const newAdjustments: PriceAdjustmentRecord[] = [];
  const appliedAt = new Date().toISOString();

  const updatedProducts = products.map((p) => {
    // Idempotency: never cut an already-adjusted product twice
    if (alreadyAdjustedIds.has(p.id)) return p;
    const row = previewMap.get(p.id);
    if (!row || row.status === 'SKIPPED') return p;

    const newPriceEUR = Math.round(row.newPriceCents) / 100;
    const newOrigEUR =
      config.onSaleProducts === 'adjustBoth' && p.originalPriceEUR
        ? Math.round((p.originalPriceEUR * (100 - row.effectivePercent))) / 100
        : p.originalPriceEUR;

    newAdjustments.push({
      adjustmentId,
      productId: p.id,
      sku: p.sku,
      currency: 'EUR',
      originalPriceCents: row.oldPriceCents,
      originalCompareAtCents: p.originalPriceEUR ? Math.round(p.originalPriceEUR * 100) : undefined,
      percent: row.targetPercent,
      newPriceCents: row.newPriceCents,
      effectivePercent: row.effectivePercent,
      appliedAt,
      mode: config.mode,
      seed: config.seed,
    });

    return {
      ...p,
      priceEUR: newPriceEUR,
      originalPriceEUR: newOrigEUR,
    };
  });

  return { updatedProducts, newAdjustments, adjustmentId };
}

export function rollbackPriceCutData(
  products: Product[],
  adjustments: PriceAdjustmentRecord[],
  targetAdjustmentId: string
): Product[] {
  const map = new Map(
    adjustments
      .filter((a) => a.adjustmentId === targetAdjustmentId)
      .map((a) => [a.productId, a])
  );
  return products.map((p) => {
    const adj = map.get(p.id);
    if (!adj) return p;
    return {
      ...p,
      priceEUR: adj.originalPriceCents / 100,
      originalPriceEUR: adj.originalCompareAtCents ? adj.originalCompareAtCents / 100 : p.originalPriceEUR,
    };
  });
}

if (process.argv[1]?.endsWith('cut-engine.ts')) {
  const config = JSON.parse(fs.readFileSync('seo/price-cut.config.json', 'utf-8')) as PriceCutConfig;
  const adjustmentsPath = 'seo/price-adjustments.json';
  const existingAdjustments: PriceAdjustmentRecord[] = fs.existsSync(adjustmentsPath)
    ? JSON.parse(fs.readFileSync(adjustmentsPath, 'utf-8'))
    : [];

  const rollbackArg = process.argv.find((a) => a.startsWith('--rollback='));
  if (rollbackArg) {
    const targetId = rollbackArg.split('=')[1];
    const restored = rollbackPriceCutData(INITIAL_PRODUCTS, existingAdjustments, targetId);
    let mockSrc = fs.readFileSync('src/data/mockData.ts', 'utf-8');
    restored.forEach((p, idx) => {
      const cur = INITIAL_PRODUCTS[idx];
      if (p.priceEUR !== cur.priceEUR) {
        mockSrc = mockSrc.replace(
          new RegExp(`(id:\\s*'${p.id}'[\\s\\S]*?priceEUR:\\s*)${cur.priceEUR.toFixed(2)}`),
          `$1${p.priceEUR.toFixed(2)}`
        );
      }
      if (p.originalPriceEUR && cur.originalPriceEUR && p.originalPriceEUR !== cur.originalPriceEUR) {
        mockSrc = mockSrc.replace(
          new RegExp(`(id:\\s*'${p.id}'[\\s\\S]*?originalPriceEUR:\\s*)${cur.originalPriceEUR.toFixed(2)}`),
          `$1${p.originalPriceEUR.toFixed(2)}`
        );
      }
    });
    fs.writeFileSync('src/data/mockData.ts', mockSrc);
    fs.writeFileSync(
      adjustmentsPath,
      JSON.stringify(existingAdjustments.filter((a) => a.adjustmentId !== targetId), null, 2)
    );
    console.log(`Rolled back adjustment ${targetId} in src/data/mockData.ts.`);
  } else if (process.argv.includes('--apply')) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = `seo/price-backup-${timestamp}.json`;
    fs.writeFileSync(
      backupPath,
      JSON.stringify(
        INITIAL_PRODUCTS.map((p) => ({
          id: p.id,
          sku: p.sku,
          priceEUR: p.priceEUR,
          originalPriceEUR: p.originalPriceEUR,
        })),
        null,
        2
      )
    );

    const { updatedProducts, newAdjustments, adjustmentId } = applyPriceCutToData(
      INITIAL_PRODUCTS,
      config,
      existingAdjustments
    );

    if (newAdjustments.length === 0) {
      console.log('No products modified (already adjusted — idempotent no-op).');
    } else {
      let mockSrc = fs.readFileSync('src/data/mockData.ts', 'utf-8');
      updatedProducts.forEach((p, idx) => {
        const cur = INITIAL_PRODUCTS[idx];
        if (p.priceEUR !== cur.priceEUR) {
          mockSrc = mockSrc.replace(
            new RegExp(`(id:\\s*'${p.id}'[\\s\\S]*?priceEUR:\\s*)${cur.priceEUR.toFixed(2)}`),
            `$1${p.priceEUR.toFixed(2)}`
          );
        }
        if (p.originalPriceEUR && cur.originalPriceEUR && p.originalPriceEUR !== cur.originalPriceEUR) {
          mockSrc = mockSrc.replace(
            new RegExp(`(id:\\s*'${p.id}'[\\s\\S]*?originalPriceEUR:\\s*)${cur.originalPriceEUR.toFixed(2)}`),
            `$1${p.originalPriceEUR.toFixed(2)}`
          );
        }
      });
      fs.writeFileSync('src/data/mockData.ts', mockSrc);
      fs.writeFileSync(
        adjustmentsPath,
        JSON.stringify([...existingAdjustments, ...newAdjustments], null, 2)
      );
      console.log(`Applied price cut (${adjustmentId}) to ${newAdjustments.length} products. Backup: ${backupPath}`);
    }
  } else {
    const rows = computePriceCutPreview(INITIAL_PRODUCTS, config);
    const csvPath = writeDryRunCsv(rows, '2026-12-21');
    const changed = rows.filter((r) => r.status !== 'SKIPPED');
    const avgPct = changed.reduce((s, r) => s + r.effectivePercent, 0) / (changed.length || 1);
    const beforeEUR = rows.reduce((s, r) => s + r.oldPriceCents, 0) / 100;
    const afterEUR = rows.reduce((s, r) => s + r.newPriceCents, 0) / 100;
    console.log(`Dry-run preview written to ${csvPath}`);
    console.log(`Products: ${changed.length} adjusted, ${rows.length - changed.length} skipped`);
    console.log(`Average effective cut: ${avgPct.toFixed(2)}%`);
    console.log(`Catalog unit sum: €${beforeEUR.toFixed(2)} -> €${afterEUR.toFixed(2)}`);
  }
}
