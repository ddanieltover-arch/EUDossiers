export interface SpendTier {
  minSpendCents: number;
  discountPercent: number;
  label: string;
}

export interface SeasonalPromoConfig {
  /** Global kill switch for the entire seasonal campaign */
  enabled: boolean;
  campaignId: string;
  campaignName: string;
  seasonLabel: string;
  headline: string;
  subheadline: string;
  promoCode: string;
  timezone: string;
  startAt: string;
  endAt: string;
  /** Hard guardrail: never exceed 20% discount */
  maxDiscountPercent: number;
  /** Free insured EU courier threshold in EUR cents (50000 = €500.00) */
  freeShippingThresholdCents: number;
  /** Stack with wholesale tiers: default false (best-of applies) */
  stackWithWholesale: boolean;
  spendTiers: SpendTier[];
  termsSummary: string;
}

export const ACTIVE_SEASONAL_PROMO: SeasonalPromoConfig = {
  enabled: true,
  campaignId: 'winter-2026-year-end',
  campaignName: 'Winter & Year-End Priority Dispatch',
  seasonLabel: 'Winter 2026 / Q1 Prep',
  headline: 'Free Insured EU Courier Over €500 + Year-End Spend & Save',
  subheadline:
    'Automatic €500+ free insured courier dispatch across the EU, plus up to 15% Spend & Save on eligible orders through 4 January 2027.',
  promoCode: 'WINTER500',
  timezone: 'Europe/Berlin',
  startAt: '2026-12-21T00:00:00+01:00',
  endAt: '2027-01-04T23:59:59+01:00',
  maxDiscountPercent: 20,
  freeShippingThresholdCents: 50000,
  stackWithWholesale: false,
  spendTiers: [
    { minSpendCents: 80000, discountPercent: 10, label: 'Winter Tier 1 (€800+)' },
    { minSpendCents: 150000, discountPercent: 15, label: 'Winter Tier 2 (€1,500+)' },
  ],
  termsSummary:
    'Valid 21 Dec 2026 – 4 Jan 2027 (23:59 CET). Free insured EU courier applies automatically on qualifying orders of €500+. Spend & Save (10% at €800+, 15% at €1,500+) is capped at 20% max, does not stack with wholesale tiers (best-of applies), and excludes items under compliance review.',
};
