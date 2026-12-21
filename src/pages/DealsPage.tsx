import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle,
  Clock,
  Layers,
  Mail,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { ACTIVE_SEASONAL_PROMO } from '../config/promoConfig';
import { getPromoLifecycleState } from '../utils/promoEngine';
import { formatCentsEUR } from '../utils/wholesalePricing';
import { SITE_NAME, WHATSAPP_URL } from '../brand';
import { useSeoMeta } from '../utils/seo';

const DEALS_FAQS = [
  {
    q: 'What is the Winter & Year-End offer at Eudossier and how do I get it?',
    a: `From 21 December 2026 through 4 January 2027 (23:59 CET), qualifying orders of €500 or more receive complimentary insured EU courier delivery automatically, and eligible baskets of €800+ or €1,500+ unlock 10% or 15% Spend & Save (non-stackable with wholesale tiers; best-of applies).`,
  },
  {
    q: 'Do I need to enter a promo code at checkout?',
    a: `No code is required — ${ACTIVE_SEASONAL_PROMO.promoCode} benefits are calculated automatically on eligible items at cart and server checkout.`,
  },
  {
    q: 'Can I combine seasonal Spend & Save with Wholesale bulk tiers?',
    a: 'No. To protect transparent pricing, seasonal Spend & Save and Wholesale quantity tiers use a best-of rule: whichever saves you more applies automatically.',
  },
  {
    q: 'Which items are excluded from automated seasonal discounts?',
    a: 'Items currently under Phase 3 compliance review remain excluded from automated checkout discounts and require direct quotation via Proforma Invoice, Email, or WhatsApp.',
  },
];

function useCountdown(targetIso: string) {
  const [remaining, setRemaining] = useState(() => Math.max(0, new Date(targetIso).getTime() - Date.now()));
  useEffect(() => {
    const id = setInterval(() => {
      setRemaining(Math.max(0, new Date(targetIso).getTime() - Date.now()));
    }, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
  const hours = Math.floor((remaining / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((remaining / (1000 * 60)) % 60);
  const seconds = Math.floor((remaining / 1000) % 60);
  return { remaining, days, hours, minutes, seconds };
}

export const DealsPage: React.FC = () => {
  const state = getPromoLifecycleState(ACTIVE_SEASONAL_PROMO);
  const isActive = state === 'active';
  const countdown = useCountdown(ACTIVE_SEASONAL_PROMO.endAt);

  const [alertEmail, setAlertEmail] = useState('');
  const [alertSent, setAlertSent] = useState(false);
  const [alertSending, setAlertSending] = useState(false);

  useSeoMeta({
    title: isActive
      ? `Winter & Year-End Offers: Free EU Courier €500+ | ${SITE_NAME}`
      : `Seasonal Offers & Upcoming Promotions | ${SITE_NAME}`,
    description: isActive
      ? ACTIVE_SEASONAL_PROMO.subheadline
      : `Explore current EU catalogue resources, wholesale bulk tiers, and sign up for upcoming ${SITE_NAME} seasonal offers.`,
    canonical: 'https://eudossier.eu/deals',
  });

  useEffect(() => {
    try {
      (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.('event', 'promo_view', {
        campaign: ACTIVE_SEASONAL_PROMO.campaignId,
        state,
      });
    } catch {}

    const scriptId = 'deals-structured-data';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://eudossier.eu/' },
            { '@type': 'ListItem', position: 2, name: 'Seasonal Offers', item: 'https://eudossier.eu/deals' },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: DEALS_FAQS.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    });
    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, [state]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertEmail.trim() || alertSending) return;
    setAlertSending(true);
    try {
      await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Seasonal Offer Subscriber',
          email: alertEmail.trim(),
          subject: 'other',
          message: `Subscribed to seasonal promo alerts on /deals (${ACTIVE_SEASONAL_PROMO.campaignId}).`,
        }),
      });
      (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.('event', 'promo_signup', {
        campaign: ACTIVE_SEASONAL_PROMO.campaignId,
      });
      setAlertSent(true);
    } catch {
      setAlertSent(true);
    } finally {
      setAlertSending(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-[#035e5c] to-[#04928F] text-white p-8 sm:p-12 shadow-xl">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isActive ? ACTIVE_SEASONAL_PROMO.seasonLabel : 'Campaign Ended · Next Offers'}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight font-display">
            {isActive ? ACTIVE_SEASONAL_PROMO.headline : 'Seasonal Offers & Priority Dispatch'}
          </h1>

          <p className="text-base sm:text-lg text-white/90 leading-relaxed">
            {isActive
              ? ACTIVE_SEASONAL_PROMO.subheadline
              : 'Our Winter & Year-End promotional window has concluded. Explore our permanent wholesale quantity tiers or join the alert list for our upcoming Q1 campaign.'}
          </p>

          {isActive && countdown.remaining > 0 && (
            <div className="inline-flex items-center gap-3 rounded-2xl bg-black/25 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-mono">
              <Clock className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                Ends in{' '}
                <strong>
                  {countdown.days}d {String(countdown.hours).padStart(2, '0')}h{' '}
                  {String(countdown.minutes).padStart(2, '0')}m {String(countdown.seconds).padStart(2, '0')}s
                </strong>{' '}
                (CET)
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/catalogue"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white text-[#035e5c] font-bold px-5 py-3 text-sm shadow-md hover:bg-slate-100 transition-colors"
            >
              <span>Browse Catalogue</span>
            </Link>
            <Link
              to="/wholesale"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white font-semibold px-5 py-3 text-sm transition-colors"
            >
              <Layers className="w-4 h-4" />
              <span>Wholesale Bulk Builder (Up to 30% Off)</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Answer Block (AI Search / GEO) */}
      <section className="rounded-2xl border border-[#04928F]/30 bg-[#04928F]/5 p-6 space-y-2">
        <h2 className="text-base font-extrabold text-[var(--color-text-primary)]">
          Quick Answer: How the {ACTIVE_SEASONAL_PROMO.campaignName} Works
        </h2>
        <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
          {DEALS_FAQS[0].a}
        </p>
      </section>

      {/* Offer Tiers */}
      {isActive && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-2">
            <Truck className="w-6 h-6 text-[#04928F]" />
            <div className="text-xs font-bold uppercase tracking-wider text-[#04928F]">Hero Benefit</div>
            <h3 className="text-lg font-extrabold text-[var(--color-text-primary)]">
              Free Insured EU Courier ({formatCentsEUR(ACTIVE_SEASONAL_PROMO.freeShippingThresholdCents)}+)
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              Qualifying orders over {formatCentsEUR(ACTIVE_SEASONAL_PROMO.freeShippingThresholdCents)} automatically receive zero-cost insured dispatch from our EU hubs.
            </p>
          </div>

          {ACTIVE_SEASONAL_PROMO.spendTiers.map((tier) => (
            <div
              key={tier.label}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-2"
            >
              <Sparkles className="w-6 h-6 text-[#04928F]" />
              <div className="text-xs font-bold uppercase tracking-wider text-[#04928F]">{tier.label}</div>
              <h3 className="text-lg font-extrabold text-[var(--color-text-primary)]">
                Save {tier.discountPercent}% on Eligible Orders
              </h3>
              <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                Applies automatically at {formatCentsEUR(tier.minSpendCents)}+ (best-of rule vs wholesale tiers, capped at {ACTIVE_SEASONAL_PROMO.maxDiscountPercent}%).
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Terms & Early Access Signup */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-3">
          <div className="flex items-center gap-2 font-bold text-[var(--color-text-primary)]">
            <ShieldCheck className="w-5 h-5 text-[#04928F]" />
            <h2>Plain-Language Terms &amp; Exclusions</h2>
          </div>
          <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
            {ACTIVE_SEASONAL_PROMO.termsSummary}
          </p>
          <div className="pt-2 flex flex-wrap gap-3 text-xs">
            <Link to="/privacy" className="text-[#04928F] font-semibold hover:underline">
              Privacy &amp; Returns Policy
            </Link>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
            >
              Ask on WhatsApp
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-[var(--color-text-primary)]">
            <Mail className="w-5 h-5 text-[#04928F]" />
            <h2>Get Notified for Q1 2027 Offers</h2>
          </div>
          {alertSent ? (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>You are subscribed for upcoming seasonal &amp; wholesale updates.</span>
            </div>
          ) : (
            <form onSubmit={handleSignup} className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
                placeholder="you@company.eu"
                aria-label="Email for seasonal offer alerts"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
              />
              <button
                type="submit"
                disabled={alertSending}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#04928F] hover:bg-[#037c7a] text-white font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                {alertSending ? 'Saving...' : 'Notify Me'}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold text-[var(--color-text-primary)] font-display">
          Seasonal Offers FAQ
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DEALS_FAQS.map((faq) => (
            <details
              key={faq.q}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-4"
            >
              <summary className="font-bold text-sm text-[var(--color-text-primary)] cursor-pointer">
                {faq.q}
              </summary>
              <p className="mt-2 text-xs text-[var(--color-text-muted)] leading-relaxed">{faq.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
};

export default DealsPage;
