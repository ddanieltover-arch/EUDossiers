import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Trash2, ArrowRight, ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../context/StoreContext';
import { getLocalizedProductName } from '../data/productNameTranslations';
import { getProductPath } from '../utils/productSlug';
import { useSeoMeta } from '../utils/seo';
import { isProductUnderComplianceReview } from '../data/compliancePolicy';

const CartPage: React.FC = () => {
  const {
    cart,
    updateCartQuantity,
    removeFromCart,
    formatPriceEUR,
    cartSubtotalEUR,
    cartTotalEUR,
    wholesaleCalculation,
    seasonalPromo,
  } = useStore();
  const { t, i18n } = useTranslation('cart');
  const { t: tc } = useTranslation('common');

  useSeoMeta({
    title: 'Shopping Cart | Eudossier',
    canonical: 'https://eudossier.eu/cart',
    robots: 'noindex, follow',
  });

  if (cart.length === 0) {
    return (
      <div className="max-w-lg mx-auto text-center py-24 space-y-4">
        <ShoppingBag className="w-16 h-16 text-[var(--color-text-muted)] mx-auto" />
        <h1 className="text-2xl font-black text-[var(--color-text-primary)]">{t('emptyTitle')}</h1>
        <p className="text-sm text-[var(--color-text-muted)]">{t('emptyBody')}</p>
        <Link to="/catalogue" className="inline-flex items-center space-x-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition-all shadow-md">
          <span>{tc('nav.catalogue')}</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-[var(--color-text-primary)]">{t('title')}</h1>
          <p className="text-xs text-[var(--color-text-muted)]">{cart.length} {cart.length === 1 ? 'item' : 'items'} · EUR (€)</p>
        </div>
        <Link to="/catalogue" className="text-xs text-blue-500 hover:text-blue-400 font-semibold flex items-center space-x-1">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t('continueShopping')}</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-3">
          {cart.map(item => {
            const localizedName = getLocalizedProductName(item.product, i18n.language);
            return (
            <div key={item.product.id} className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-4 flex items-center space-x-4">
              <Link to={getProductPath(item.product)} className="shrink-0">
                <img src={item.product.imageUrl} alt={localizedName} referrerPolicy="no-referrer" className="w-20 h-20 object-cover rounded-xl bg-[var(--color-bg-tertiary)]" />
              </Link>

              <div className="flex-1 min-w-0 space-y-1.5">
                <Link to={getProductPath(item.product)} className="font-bold text-sm text-[var(--color-text-primary)] hover:text-blue-500 transition-colors block truncate">
                  {localizedName}
                </Link>
                <div className="text-[11px] text-[var(--color-text-muted)]">
                  {item.product.originFlag} {item.product.originCountry} · SKU: {item.product.sku}
                </div>
                {(() => {
                  const line = wholesaleCalculation.lines.find(l => l.productId === item.product.id);
                  const unitEUR = line ? line.unitPriceCents / 100 : item.product.priceEUR;
                  return (
                    <div className="text-xs font-semibold text-[var(--color-text-secondary)] flex flex-wrap items-center gap-2">
                      <span>{formatPriceEUR(unitEUR)} each</span>
                      {line && line.discountPercent > 0 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          {line.tier.label} (-{line.discountPercent}%)
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="flex items-center bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)] p-1">
                <button onClick={() => updateCartQuantity(item.product.id, item.quantity - 1)} className="w-7 h-7 rounded-lg bg-[var(--color-bg-card-hover)] text-[var(--color-text-primary)] font-bold flex items-center justify-center text-sm">-</button>
                <span className="w-8 text-center font-bold text-sm text-[var(--color-text-primary)]">{item.quantity}</span>
                <button onClick={() => updateCartQuantity(item.product.id, item.quantity + 1)} disabled={item.quantity >= item.product.totalStock} className="w-7 h-7 rounded-lg bg-[var(--color-bg-card-hover)] disabled:opacity-40 text-[var(--color-text-primary)] font-bold flex items-center justify-center text-sm">+</button>
              </div>

              <div className="text-right shrink-0">
                {(() => {
                  const line = wholesaleCalculation.lines.find(l => l.productId === item.product.id);
                  const lineTotalEUR = line ? line.lineTotalCents / 100 : item.product.priceEUR * item.quantity;
                  return <div className="font-extrabold text-sm text-[var(--color-text-primary)]">{formatPriceEUR(lineTotalEUR)}</div>;
                })()}
              </div>

              <button onClick={() => removeFromCart(item.product.id)} className="text-[var(--color-text-muted)] hover:text-rose-500 p-1.5 rounded-lg transition-colors shrink-0" title={t('remove')}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );})}
        </div>

        <div className="lg:col-span-1">
          <div className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4 sticky top-24">
            <h3 className="font-bold text-sm text-[var(--color-text-primary)]">{t('summary')}</h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-[var(--color-text-muted)]">
                <span>{t('subtotal')}</span>
                <span className="text-[var(--color-text-secondary)] font-medium">{formatPriceEUR(cartSubtotalEUR)}</span>
              </div>
              {wholesaleCalculation.totalSavingsCents > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span>Bulk Tier Savings ({wholesaleCalculation.activeTierLabel})</span>
                  <span>-{formatPriceEUR(wholesaleCalculation.totalSavingsCents / 100)}</span>
                </div>
              )}
              {seasonalPromo.promoDiscountCents > 0 && (
                <div className="flex justify-between text-amber-600 dark:text-amber-400 font-semibold">
                  <span>Seasonal Offer ({seasonalPromo.appliedTierLabel})</span>
                  <span>-{formatPriceEUR(seasonalPromo.promoDiscountCents / 100)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-3 border-t border-[var(--color-border)] font-bold">
                <span className="text-[var(--color-text-primary)] text-sm">{t('total')}</span>
                <span className="text-lg text-[var(--color-text-primary)] font-black">{formatPriceEUR(cartTotalEUR)}</span>
              </div>
            </div>

            {seasonalPromo.isActive && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs space-y-1.5">
                <div className="font-semibold text-[var(--color-text-primary)]">
                  {seasonalPromo.qualifiesForFreeShipping
                    ? 'Free Insured EU Courier Unlocked!'
                    : `Add ${formatPriceEUR(seasonalPromo.amountToFreeShippingCents / 100)} more for Free Insured EU Courier`}
                </div>
                <div className="w-full h-2 rounded-full bg-[var(--color-bg-tertiary)] overflow-hidden">
                  <div
                    className="h-full bg-[#04928F] transition-all"
                    style={{ width: `${seasonalPromo.freeShippingProgressPercent}%` }}
                  />
                </div>
              </div>
            )}

            {wholesaleCalculation.nextTierNudge && (
              <div className="rounded-xl bg-[#04928F]/10 border border-[#04928F]/25 p-3 text-xs text-[var(--color-text-primary)]">
                Add <strong>{wholesaleCalculation.nextTierNudge.unitsNeeded} more</strong> to reach{' '}
                <strong>{wholesaleCalculation.nextTierNudge.nextTier.label} (-{wholesaleCalculation.nextTierNudge.discountPercent}%)</strong>.{' '}
                <Link to="/wholesale" className="text-[#04928F] font-bold hover:underline">
                  Open Bulk Builder →
                </Link>
              </div>
            )}

            {cart.some(item => isProductUnderComplianceReview(item.product)) ? (
              <div className="space-y-2">
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-300 space-y-1">
                  <span className="font-bold block text-amber-200">Compliance Restriction</span>
                  <span className="text-amber-300/90 leading-relaxed block">
                    Your cart contains items currently under compliance review. Remove restricted items to proceed.
                  </span>
                </div>
                <button
                  disabled
                  className="w-full bg-[var(--color-bg-tertiary)] text-[var(--color-text-muted)] border border-[var(--color-border)] font-bold py-3.5 rounded-xl text-xs flex items-center justify-center space-x-2 cursor-not-allowed"
                >
                  <span>Checkout Unavailable (Under Review)</span>
                </button>
              </div>
            ) : (
              <Link
                to="/checkout"
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3.5 rounded-xl text-xs flex items-center justify-center space-x-2 transition-all shadow-lg shadow-blue-600/20"
              >
                <span>{tc('actions.proceedCheckout')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CartPage;
