import { Product } from '../types';
import {
  DEFAULT_WHOLESALE_CONFIG,
  WholesaleConfig,
  WholesaleTierRule,
} from '../config/wholesaleConfig';

export interface ResolvedTierPrice {
  tier: WholesaleTierRule;
  retailUnitCents: number;
  effectiveUnitCents: number;
  unitSavingsCents: number;
  discountPercent: number;
  marginPercent: number;
}

export interface NextTierNudge {
  nextTier: WholesaleTierRule;
  unitsNeeded: number;
  nextUnitCents: number;
  savingsPerUnitCents: number;
  discountPercent: number;
}

export interface WholesaleLineCalculation {
  productId: string;
  sku: string;
  name: string;
  category: string;
  originCountry: string;
  weightKg: number;
  quantity: number;
  countingQuantity: number;
  tier: WholesaleTierRule;
  retailUnitCents: number;
  unitPriceCents: number;
  unitSavingsCents: number;
  discountPercent: number;
  lineRetailTotalCents: number;
  lineTotalCents: number;
  lineSavingsCents: number;
  exceedsStock: boolean;
  availableStock: number;
}

export interface WholesaleOrderCalculation {
  lines: WholesaleLineCalculation[];
  totalUnits: number;
  retailSubtotalCents: number;
  wholesaleSubtotalCents: number;
  totalSavingsCents: number;
  /** Highest tier label reached across the order */
  activeTierLabel: string;
  activeDiscountPercent: number;
  qualifiesForMoq: boolean;
  qualifiesForFreeBulkShipping: boolean;
  nextTierNudge: NextTierNudge | null;
  hasStockIssues: boolean;
}

export function toCents(amountEUR: number): number {
  if (!Number.isFinite(amountEUR) || amountEUR < 0) return 0;
  return Math.round(amountEUR * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function formatCentsEUR(cents: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(fromCents(cents));
}

export function isProductWholesaleEligible(
  product: Pick<Product, 'id'>,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): boolean {
  if (!config.enabled) return false;
  if (config.excludedProductIds.includes(product.id)) return false;
  if (config.productOverrides[product.id]?.excluded) return false;
  return true;
}

/**
 * Returns the calibrated tiers for a product, enforcing the configured
 * minimum net margin floor so discounts never erode profitability below floor.
 */
export function getTiers(
  product: Pick<Product, 'id' | 'category' | 'priceEUR' | 'originalPriceEUR'>,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): WholesaleTierRule[] {
  if (!isProductWholesaleEligible(product, config)) {
    return [config.tiers[0]];
  }

  const override = config.productOverrides[product.id];
  const rawTiers =
    override?.tiers ||
    config.categoryRules[product.category] ||
    config.tiers;

  const baseRetailCents = toCents(
    config.stackWithSale
      ? product.priceEUR
      : product.originalPriceEUR && product.originalPriceEUR > product.priceEUR
      ? product.originalPriceEUR
      : product.priceEUR
  );

  const costCents =
    override?.costCents ??
    Math.round(baseRetailCents * config.defaultAssumedCostRatio);

  const minAllowedUnitCents =
    costCents > 0
      ? Math.ceil(costCents / (1 - config.minMarginFloorPercent / 100))
      : 0;

  return rawTiers.map((tier) => {
    const rawTierUnitCents = Math.round(
      (baseRetailCents * (100 - tier.discountPercent)) / 100
    );
    if (tier.discountPercent > 0 && rawTierUnitCents < minAllowedUnitCents && baseRetailCents > 0) {
      const cappedDiscount = Math.max(
        0,
        Math.floor(((baseRetailCents - minAllowedUnitCents) / baseRetailCents) * 100)
      );
      return { ...tier, discountPercent: cappedDiscount };
    }
    return tier;
  });
}

export function getMaxWholesaleDiscountPercent(
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): number {
  return config.tiers.reduce((max, t) => Math.max(max, t.discountPercent), 0);
}

/**
 * Resolves the unit price in EUR cents for a product at a given counting quantity.
 */
export function getUnitPrice(
  product: Pick<Product, 'id' | 'category' | 'priceEUR' | 'originalPriceEUR'>,
  quantity: number,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): ResolvedTierPrice {
  const safeQty = Math.max(1, Math.floor(quantity || 1));
  const currentSaleCents = toCents(product.priceEUR);
  const compareRetailCents = toCents(
    product.originalPriceEUR && product.originalPriceEUR > product.priceEUR
      ? product.originalPriceEUR
      : product.priceEUR
  );

  const tiers = getTiers(product, config);
  const matchedTier =
    tiers.find(
      (t) => safeQty >= t.minQty && (t.maxQty === null || safeQty <= t.maxQty)
    ) || tiers[0];

  const override = config.productOverrides[product.id];
  const fixedMatch = override?.fixedTierPricesCents
    ?.filter((f) => safeQty >= f.minQty)
    .sort((a, b) => b.minQty - a.minQty)[0];

  let tierUnitCents: number;
  if (fixedMatch) {
    tierUnitCents = fixedMatch.unitPriceCents;
  } else {
    const baseForDiscount = config.stackWithSale
      ? currentSaleCents
      : compareRetailCents;
    tierUnitCents = Math.round(
      (baseForDiscount * (100 - matchedTier.discountPercent)) / 100
    );
  }

  // If stackWithSale is OFF and product is already on sale, use whichever is lower
  const effectiveUnitCents = config.stackWithSale
    ? tierUnitCents
    : Math.min(tierUnitCents, currentSaleCents);

  const unitSavingsCents = Math.max(0, currentSaleCents - effectiveUnitCents);
  const effectiveDiscountPercent =
    currentSaleCents > 0
      ? Math.round(((currentSaleCents - effectiveUnitCents) / currentSaleCents) * 100)
      : 0;

  const costCents =
    override?.costCents ??
    Math.round(compareRetailCents * config.defaultAssumedCostRatio);
  const marginPercent =
    effectiveUnitCents > 0
      ? Math.round(((effectiveUnitCents - costCents) / effectiveUnitCents) * 100)
      : 0;

  return {
    tier: matchedTier,
    retailUnitCents: currentSaleCents,
    effectiveUnitCents,
    unitSavingsCents,
    discountPercent: Math.max(matchedTier.discountPercent, effectiveDiscountPercent),
    marginPercent,
  };
}

export function getNextTier(
  product: Pick<Product, 'id' | 'category' | 'priceEUR' | 'originalPriceEUR'>,
  quantity: number,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): NextTierNudge | null {
  if (!isProductWholesaleEligible(product, config)) return null;
  const safeQty = Math.max(0, Math.floor(quantity || 0));
  const tiers = getTiers(product, config);
  const next = tiers.find((t) => t.minQty > safeQty && t.discountPercent > 0);
  if (!next) return null;

  const current = getUnitPrice(product, Math.max(1, safeQty), config);
  const target = getUnitPrice(product, next.minQty, config);
  if (target.effectiveUnitCents >= current.effectiveUnitCents) return null;

  return {
    nextTier: next,
    unitsNeeded: next.minQty - safeQty,
    nextUnitCents: target.effectiveUnitCents,
    savingsPerUnitCents: current.effectiveUnitCents - target.effectiveUnitCents,
    discountPercent: target.discountPercent,
  };
}

export function getLineTotal(
  product: Pick<Product, 'id' | 'category' | 'priceEUR' | 'originalPriceEUR'>,
  quantity: number,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): number {
  const safeQty = Math.max(0, Math.floor(quantity || 0));
  if (safeQty === 0) return 0;
  const resolved = getUnitPrice(product, safeQty, config);
  return resolved.effectiveUnitCents * safeQty;
}

/**
 * Computes full wholesale order pricing across a list of selected items.
 * Supports wholeCart, perCategory, and perProduct counting modes.
 */
export function calculateWholesaleOrder(
  items: Array<{ product: Product; quantity: number }>,
  config: WholesaleConfig = DEFAULT_WHOLESALE_CONFIG
): WholesaleOrderCalculation {
  const validItems = items.filter((it) => it.quantity > 0);
  const totalEligibleUnits = validItems.reduce(
    (sum, it) =>
      isProductWholesaleEligible(it.product, config) ? sum + it.quantity : sum,
    0
  );

  const categoryTotals: Record<string, number> = {};
  for (const it of validItems) {
    if (isProductWholesaleEligible(it.product, config)) {
      categoryTotals[it.product.category] =
        (categoryTotals[it.product.category] || 0) + it.quantity;
    }
  }

  let retailSubtotalCents = 0;
  let wholesaleSubtotalCents = 0;
  let hasStockIssues = false;
  let highestDiscountPercent = 0;
  let activeTierLabel = 'Retail';
  let activeTierId = 'retail';

  const lines: WholesaleLineCalculation[] = validItems.map(({ product, quantity }) => {
    const qty = Math.max(1, Math.floor(quantity));
    const eligible = isProductWholesaleEligible(product, config);

    let countingQty = qty;
    if (eligible) {
      if (config.tierCountingMode === 'wholeCart') {
        countingQty = totalEligibleUnits;
      } else if (config.tierCountingMode === 'perCategory') {
        countingQty = categoryTotals[product.category] || qty;
      }
    }

    const resolved = getUnitPrice(product, countingQty, config);
    const lineRetailTotalCents = resolved.retailUnitCents * qty;
    const lineTotalCents = resolved.effectiveUnitCents * qty;
    const lineSavingsCents = Math.max(0, lineRetailTotalCents - lineTotalCents);
    const exceedsStock = qty > product.totalStock;

    if (exceedsStock) hasStockIssues = true;
    if (resolved.discountPercent >= highestDiscountPercent) {
      highestDiscountPercent = resolved.discountPercent;
      activeTierLabel = resolved.tier.label;
      activeTierId = resolved.tier.id;
    }

    retailSubtotalCents += lineRetailTotalCents;
    wholesaleSubtotalCents += lineTotalCents;

    return {
      productId: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category,
      originCountry: product.originCountry,
      weightKg: product.weightKg,
      quantity: qty,
      countingQuantity: countingQty,
      tier: resolved.tier,
      retailUnitCents: resolved.retailUnitCents,
      unitPriceCents: resolved.effectiveUnitCents,
      unitSavingsCents: resolved.unitSavingsCents,
      discountPercent: resolved.discountPercent,
      lineRetailTotalCents,
      lineTotalCents,
      lineSavingsCents,
      exceedsStock,
      availableStock: product.totalStock,
    };
  });

  const totalUnits = validItems.reduce((sum, it) => sum + it.quantity, 0);
  const totalSavingsCents = Math.max(0, retailSubtotalCents - wholesaleSubtotalCents);
  const qualifiesForMoq = totalEligibleUnits >= config.globalMoq;

  const freeShippingMinQty = config.freeShippingFromTierId
    ? config.tiers.find((t) => t.id === config.freeShippingFromTierId)?.minQty ?? Infinity
    : Infinity;
  const qualifiesForFreeBulkShipping = totalEligibleUnits >= freeShippingMinQty;

  // Compute order-level next tier nudge in wholeCart mode using first eligible item
  let nextTierNudge: NextTierNudge | null = null;
  if (config.tierCountingMode === 'wholeCart' && validItems.length > 0) {
    const sampleEligible = validItems.find((it) =>
      isProductWholesaleEligible(it.product, config)
    );
    if (sampleEligible) {
      nextTierNudge = getNextTier(sampleEligible.product, totalEligibleUnits, config);
    }
  } else if (validItems.length > 0) {
    const first = validItems[0];
    nextTierNudge = getNextTier(first.product, first.quantity, config);
  }

  return {
    lines,
    totalUnits,
    retailSubtotalCents,
    wholesaleSubtotalCents,
    totalSavingsCents,
    activeTierLabel: activeTierId === 'retail' && totalUnits === 0 ? 'Retail' : activeTierLabel,
    activeDiscountPercent: highestDiscountPercent,
    qualifiesForMoq,
    qualifiesForFreeBulkShipping,
    nextTierNudge,
    hasStockIssues,
  };
}
