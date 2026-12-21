import { ACTIVE_SEASONAL_PROMO, SeasonalPromoConfig } from '../config/promoConfig';
import { isProductUnderComplianceReview } from '../data/compliancePolicy';

export type PromoLifecycleState = 'upcoming' | 'active' | 'ended' | 'disabled';

export interface SeasonalPromoResult {
  state: PromoLifecycleState;
  isActive: boolean;
  eligibleSubtotalCents: number;
  promoDiscountCents: number;
  promoDiscountPercent: number;
  appliedTierLabel: string | null;
  qualifiesForFreeShipping: boolean;
  amountToFreeShippingCents: number;
  freeShippingProgressPercent: number;
}

export function getPromoLifecycleState(
  config: SeasonalPromoConfig = ACTIVE_SEASONAL_PROMO,
  now: Date = new Date()
): PromoLifecycleState {
  if (!config.enabled) return 'disabled';
  const nowMs = now.getTime();
  const startMs = new Date(config.startAt).getTime();
  const endMs = new Date(config.endAt).getTime();
  if (nowMs < startMs) return 'upcoming';
  if (nowMs > endMs) return 'ended';
  return 'active';
}

/**
 * Evaluates seasonal promo eligibility and discount in integer EUR cents.
 * Enforces:
 * - schedule & kill switch
 * - exclusion of compliance-restricted items
 * - maxDiscountPercent guardrail (20%)
 * - best-of rule vs wholesale tier savings (no stacking)
 */
export function calculateSeasonalPromo(
  items: Array<{ productId: string; lineSubtotalCents: number; wholesaleDiscountPercent?: number }>,
  config: SeasonalPromoConfig = ACTIVE_SEASONAL_PROMO,
  now: Date = new Date()
): SeasonalPromoResult {
  const state = getPromoLifecycleState(config, now);
  if (state !== 'active') {
    return {
      state,
      isActive: false,
      eligibleSubtotalCents: 0,
      promoDiscountCents: 0,
      promoDiscountPercent: 0,
      appliedTierLabel: null,
      qualifiesForFreeShipping: false,
      amountToFreeShippingCents: config.freeShippingThresholdCents,
      freeShippingProgressPercent: 0,
    };
  }

  const eligibleItems = items.filter((it) => !isProductUnderComplianceReview(it.productId));
  const eligibleSubtotalCents = eligibleItems.reduce((sum, it) => sum + Math.max(0, it.lineSubtotalCents), 0);

  const qualifiesForFreeShipping =
    eligibleSubtotalCents > 0 && eligibleSubtotalCents >= config.freeShippingThresholdCents;
  const amountToFreeShippingCents = Math.max(
    0,
    config.freeShippingThresholdCents - eligibleSubtotalCents
  );
  const freeShippingProgressPercent =
    config.freeShippingThresholdCents > 0
      ? Math.min(100, Math.round((eligibleSubtotalCents / config.freeShippingThresholdCents) * 100))
      : 0;

  // Determine highest matching spend tier capped by maxDiscountPercent
  const matchedTier = [...config.spendTiers]
    .sort((a, b) => b.minSpendCents - a.minSpendCents)
    .find((t) => eligibleSubtotalCents >= t.minSpendCents);

  let promoDiscountPercent = matchedTier
    ? Math.min(matchedTier.discountPercent, config.maxDiscountPercent)
    : 0;

  // Best-of rule: do not stack if wholesale tier discount is already >= seasonal promo discount
  const hasHigherWholesale = eligibleItems.some(
    (it) => (it.wholesaleDiscountPercent || 0) >= promoDiscountPercent && promoDiscountPercent > 0
  );
  if (!config.stackWithWholesale && hasHigherWholesale) {
    promoDiscountPercent = 0;
  }

  const promoDiscountCents =
    promoDiscountPercent > 0
      ? Math.round((eligibleSubtotalCents * promoDiscountPercent) / 100)
      : 0;

  return {
    state,
    isActive: true,
    eligibleSubtotalCents,
    promoDiscountCents,
    promoDiscountPercent,
    appliedTierLabel: promoDiscountPercent > 0 && matchedTier ? matchedTier.label : null,
    qualifiesForFreeShipping,
    amountToFreeShippingCents,
    freeShippingProgressPercent,
  };
}
