import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle,
  Download,
  FileSpreadsheet,
  Layers,
  Mail,
  Package,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Truck,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { DEFAULT_WHOLESALE_CONFIG } from '../config/wholesaleConfig';
import {
  calculateWholesaleOrder,
  formatCentsEUR,
  fromCents,
  getMaxWholesaleDiscountPercent,
} from '../utils/wholesalePricing';
import { isProductUnderComplianceReview } from '../data/compliancePolicy';
import { CONTACT_EMAIL, SITE_NAME, WHATSAPP_URL } from '../brand';
import { useSeoMeta } from '../utils/seo';

function trackWholesaleEvent(eventName: string, params?: Record<string, unknown>) {
  try {
    const w = window as unknown as { gtag?: (...args: unknown[]) => void };
    w.gtag?.('event', eventName, params || {});
  } catch {
    // ignore analytics errors
  }
}

const WHOLESALE_FAQS = [
  {
    q: 'What is the minimum order quantity (MOQ) for wholesale pricing?',
    a: `Wholesale tier discounts begin at ${DEFAULT_WHOLESALE_CONFIG.globalMoq} units combined across eligible catalogue items (mix-and-match enabled by default), starting at 10% off and scaling up to ${getMaxWholesaleDiscountPercent()}% off at 100+ units.`,
  },
  {
    q: 'Can I mix and match different products to reach a higher tier?',
    a: 'Yes. In whole-cart tier mode, total units across all wholesale-eligible products count together toward your bulk discount tier.',
  },
  {
    q: 'Can I get an invoice before I pay?',
    a: 'Yes. Once you select your products and quantities in the Bulk Order Builder, click "Download your invoice" for an instant PDF Proforma Invoice or "Send invoice by email" to receive it in your inbox with a 7-day resume link.',
  },
  {
    q: 'How is shipping handled on large bulk orders?',
    a: 'Orders reaching Bulk 3 (25+ units) qualify for free insured EU courier dispatch from our Frankfurt, Amsterdam, or Lyon hubs. Smaller orders have shipping calculated transparently at checkout.',
  },
  {
    q: 'What payment methods and compliance checks apply?',
    a: 'All orders use our standard checkout (SEPA bank transfer or supported settlement options). Items currently under compliance review require direct quotation via Proforma Invoice, email, or WhatsApp.',
  },
];

export const WholesalePage: React.FC = () => {
  const { products, addToCart } = useStore();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [config, setConfig] = useState(DEFAULT_WHOLESALE_CONFIG);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [quickPasteOpen, setQuickPasteOpen] = useState(false);
  const [quickPasteText, setQuickPasteText] = useState('');
  const [resumeNotice, setResumeNotice] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Optional buyer info for Proforma Invoice
  const [showBuyerDetails, setShowBuyerDetails] = useState(false);
  const [buyerInfo, setBuyerInfo] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    address: '',
    taxId: '',
    poNumber: '',
    notes: '',
  });

  // Download PDF state
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Email Invoice Modal state
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailForm, setEmailForm] = useState({
    email: '',
    name: '',
    note: '',
    sendCopyToStore: false,
    honeypot: '',
  });
  const [isEmailSending, setIsEmailSending] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const emailTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Large-order inquiry form state
  const [inquiryForm, setInquiryForm] = useState({
    name: '',
    email: '',
    phone: '',
    productInterest: 'Mixed Bulk Order',
    estimatedQuantity: '500+',
    message: '',
    honeypot: '',
  });
  const [inquirySending, setInquirySending] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  useSeoMeta({
    title: `Wholesale & Bulk Orders | ${SITE_NAME} EU`,
    description: `Order European document specimens and dossier packages in bulk. Save up to ${getMaxWholesaleDiscountPercent()}% with tiered wholesale pricing, instant Proforma Invoices, and insured EU delivery.`,
    canonical: 'https://eudossier.eu/wholesale',
  });

  // Inject FAQPage + BreadcrumbList JSON-LD
  useEffect(() => {
    trackWholesaleEvent('wholesale_page_view');
    const scriptId = 'wholesale-structured-data';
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
            { '@type': 'ListItem', position: 2, name: 'Wholesale & Bulk Orders', item: 'https://eudossier.eu/wholesale' },
          ],
        },
        {
          '@type': 'FAQPage',
          mainEntity: WHOLESALE_FAQS.map((f) => ({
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
  }, []);

  // Load live wholesale settings
  useEffect(() => {
    fetch('/api/wholesale/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.config) setConfig(data.config);
      })
      .catch(() => {});
  }, []);

  // Restore selection from ?invoice=token
  useEffect(() => {
    const token = searchParams.get('invoice');
    if (!token) return;
    trackWholesaleEvent('invoice_resume');
    fetch(`/api/wholesale/invoice?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Could not restore invoice selection.');
        const restored: Record<string, number> = {};
        for (const item of data.items || []) {
          restored[item.productId] = item.quantity;
        }
        setQuantities(restored);
        if (data.priceChanged || data.stockChanged) {
          setResumeNotice(
            'Your saved selection has been restored and recalculated at current live prices and stock levels.'
          );
        } else {
          setResumeNotice('Your saved Proforma Invoice selection has been restored.');
        }
      })
      .catch((err) => {
        setResumeNotice(err instanceof Error ? err.message : 'Unable to restore invoice link.');
      });
  }, [searchParams]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.originCountry.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, searchTerm, categoryFilter]);

  const selectedItems = useMemo(
    () =>
      products
        .filter((p) => (quantities[p.id] || 0) > 0)
        .map((p) => ({ product: p, quantity: quantities[p.id] || 0 })),
    [products, quantities]
  );

  const orderCalc = useMemo(
    () => calculateWholesaleOrder(selectedItems, config),
    [selectedItems, config]
  );

  const hasComplianceRestrictedSelected = useMemo(
    () => selectedItems.some((it) => isProductUnderComplianceReview(it.product)),
    [selectedItems]
  );

  const isSelectionValid =
    orderCalc.lines.length > 0 && orderCalc.qualifiesForMoq && !orderCalc.hasStockIssues;

  const setProductQty = (productId: string, rawVal: number, maxStock: number) => {
    const safe = Number.isFinite(rawVal) ? Math.max(0, Math.min(maxStock, Math.floor(rawVal))) : 0;
    setQuantities((prev) => {
      const next = { ...prev, [productId]: safe };
      if (safe === 0) delete next[productId];
      return next;
    });
  };

  useEffect(() => {
    if (orderCalc.activeDiscountPercent > 0) {
      trackWholesaleEvent('bulk_tier_reached', {
        tier: orderCalc.activeTierLabel,
        discountPercent: orderCalc.activeDiscountPercent,
        totalUnits: orderCalc.totalUnits,
      });
    }
  }, [orderCalc.activeTierLabel, orderCalc.activeDiscountPercent, orderCalc.totalUnits]);

  const handleQuickPasteApply = () => {
    const lines = quickPasteText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const updated = { ...quantities };
    let matched = 0;
    for (const line of lines) {
      const [skuPart, qtyPart] = line.split(/[,\t;]+/).map((s) => s.trim());
      const qty = Math.floor(Number(qtyPart));
      if (!skuPart || !Number.isFinite(qty) || qty <= 0) continue;
      const prod = products.find(
        (p) => p.sku.toLowerCase() === skuPart.toLowerCase() || p.id.toLowerCase() === skuPart.toLowerCase()
      );
      if (prod) {
        updated[prod.id] = Math.min(prod.totalStock, qty);
        matched++;
      }
    }
    setQuantities(updated);
    setQuickPasteOpen(false);
    setQuickPasteText('');
    setStatusMessage(`Applied ${matched} SKU ${matched === 1 ? 'line' : 'lines'} from quick-add.`);
  };

  const handleCheckout = () => {
    if (!isSelectionValid) return;
    trackWholesaleEvent('invoice_to_checkout', { totalUnits: orderCalc.totalUnits });
    trackWholesaleEvent('bulk_add_to_cart', { totalUnits: orderCalc.totalUnits });

    const purchasable = selectedItems.filter((it) => !isProductUnderComplianceReview(it.product));
    if (purchasable.length === 0) {
      setStatusMessage(
        'Selected items are currently under compliance review for automated checkout. Please download/email your Proforma Invoice or use WhatsApp / the inquiry form below.'
      );
      return;
    }

    purchasable.forEach((it) => addToCart(it.product, it.quantity, false));
    navigate('/checkout');
  };

  const handleDownloadInvoice = async () => {
    if (!isSelectionValid || isDownloading) return;
    setIsDownloading(true);
    setDownloadError(null);
    setStatusMessage('Generating Proforma Invoice PDF...');
    trackWholesaleEvent('invoice_download_click', { totalUnits: orderCalc.totalUnits });

    try {
      const res = await fetch('/api/wholesale/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'download',
          items: orderCalc.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          buyer: buyerInfo,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.pdfBase64) {
        throw new Error(data.error || 'Failed to generate invoice PDF.');
      }

      const byteChars = atob(data.pdfBase64);
      const byteNums = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteNums[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([new Uint8Array(byteNums)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      a.download = data.filename || `Invoice-${SITE_NAME}-${data.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      // Fallback / cleanup
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      trackWholesaleEvent('invoice_generated', { invoiceNumber: data.invoiceNumber });
      setStatusMessage(`Proforma Invoice ${data.invoiceNumber} downloaded.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate invoice PDF.';
      setDownloadError(msg);
      setStatusMessage(msg);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleExportCsv = () => {
    if (!isSelectionValid) return;
    const headers = ['Line', 'SKU', 'Product', 'Category', 'Origin', 'Qty', 'Tier', 'Unit Price EUR', 'Line Total EUR'];
    const rows = orderCalc.lines.map((l, idx) => [
      idx + 1,
      `"${l.sku}"`,
      `"${l.name.replace(/"/g, '""')}"`,
      `"${l.category}"`,
      `"${l.originCountry}"`,
      l.quantity,
      `"${l.tier.label} (-${l.discountPercent}%)"`,
      fromCents(l.unitPriceCents).toFixed(2),
      fromCents(l.lineTotalCents).toFixed(2),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Eudossier-Wholesale-Selection-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleEmailInvoiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSelectionValid || isEmailSending) return;
    setIsEmailSending(true);
    setEmailError(null);
    setEmailSuccess(null);
    trackWholesaleEvent('invoice_email_submit', { totalUnits: orderCalc.totalUnits });

    try {
      const res = await fetch('/api/wholesale/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'email',
          items: orderCalc.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          buyer: {
            ...buyerInfo,
            email: emailForm.email.trim(),
            name: emailForm.name.trim() || buyerInfo.name,
            notes: emailForm.note.trim() || buyerInfo.notes,
          },
          sendCopyToStore: emailForm.sendCopyToStore,
          honeypot: emailForm.honeypot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send invoice email.');
      }
      trackWholesaleEvent('invoice_email_sent', { invoiceNumber: data.invoiceNumber });
      setEmailSuccess(`Invoice ${data.invoiceNumber} sent to ${emailForm.email.trim()}.`);
      setStatusMessage(`Invoice sent to ${emailForm.email.trim()}.`);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Unable to send invoice email.');
    } finally {
      setIsEmailSending(false);
    }
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inquirySending) return;
    setInquirySending(true);
    setInquiryError(null);
    trackWholesaleEvent('wholesale_inquiry_submit');
    try {
      const res = await fetch('/api/wholesale/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inquiryForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit inquiry.');
      setInquirySuccess(true);
    } catch (err) {
      setInquiryError(err instanceof Error ? err.message : 'Unable to submit inquiry.');
    } finally {
      setInquirySending(false);
    }
  };

  const sampleProductPriceCents = products[0] ? Math.round(products[0].priceEUR * 100) : 42750;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-14">
      {/* Live status announcement region for accessibility */}
      <div className="sr-only" aria-live="polite">
        {statusMessage}
      </div>

      {resumeNotice && (
        <div className="rounded-2xl border border-[#04928F]/30 bg-[#04928F]/10 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm text-[var(--color-text-primary)]">
            <CheckCircle className="w-5 h-5 text-[#04928F] shrink-0" />
            <span>{resumeNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setResumeNotice(null);
              if (searchParams.has('invoice')) {
                searchParams.delete('invoice');
                setSearchParams(searchParams, { replace: true });
              }
            }}
            className="text-xs font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. HERO */}
      <section className="rounded-3xl bg-gradient-to-br from-[#04928F] to-[#036f6d] text-white p-8 sm:p-12 shadow-xl">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" />
            <span>B2B & Institutional Bulk Programme · MOQ {config.globalMoq} Units</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight font-display">
            Wholesale & Bulk Orders
          </h1>
          <p className="text-base sm:text-lg text-white/90 leading-relaxed">
            Mix and match across our European catalogue, unlock up to {getMaxWholesaleDiscountPercent()}% tiered bulk savings, and download or email an official Proforma Invoice before checkout.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="#bulk-builder"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white text-[#036f6d] font-bold px-5 py-3 text-sm shadow-md hover:bg-slate-100 transition-colors"
            >
              <Package className="w-4 h-4" />
              <span>Shop wholesale products</span>
            </a>
            <a
              href="#large-order-inquiry"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white font-semibold px-5 py-3 text-sm transition-colors"
            >
              <span>Ask about large orders (500+)</span>
            </a>
          </div>
        </div>
      </section>

      {/* 2. TIER PRICING TABLE */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--color-text-primary)] font-display">
              Transparent Quantity Tier Pricing
            </h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Whole-cart mix-and-match enabled — total units across eligible items unlock your tier automatically.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {config.tiers.map((tier) => {
            const exampleUnitCents = Math.round((sampleProductPriceCents * (100 - tier.discountPercent)) / 100);
            const exampleSavedCents = Math.max(0, (sampleProductPriceCents - exampleUnitCents) * tier.minQty);
            const isHighlighted = Boolean(tier.badge);
            return (
              <div
                key={tier.id}
                className={`relative rounded-2xl p-5 border flex flex-col justify-between space-y-3 transition-all ${
                  isHighlighted
                    ? 'border-[#04928F] bg-[#04928F]/5 shadow-md'
                    : 'border-[var(--color-border)] bg-[var(--color-bg-secondary)]'
                }`}
              >
                {tier.badge && (
                  <span className="inline-flex self-start items-center gap-1 rounded-full bg-[#04928F] text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5">
                    <Sparkles className="w-3 h-3" />
                    {tier.badge}
                  </span>
                )}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {tier.label}
                  </div>
                  <div className="text-lg font-extrabold text-[var(--color-text-primary)] mt-0.5">
                    {tier.maxQty ? `${tier.minQty}–${tier.maxQty} units` : `${tier.minQty}+ units`}
                  </div>
                </div>
                <div>
                  <div className="text-2xl font-black text-[#04928F]">
                    {tier.discountPercent > 0 ? `-${tier.discountPercent}%` : 'Base'}
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)] mt-1">
                    e.g. {formatCentsEUR(exampleUnitCents)} / unit
                  </div>
                  {exampleSavedCents > 0 && (
                    <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                      Save {formatCentsEUR(exampleSavedCents)}+ at {tier.minQty} units
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. HOW IT WORKS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { step: '1', title: 'Choose products', desc: 'Filter the catalogue or paste SKUs to build your bulk list.' },
          { step: '2', title: 'Set quantities', desc: `Combine ${config.globalMoq}+ units to unlock tier discounts up to ${getMaxWholesaleDiscountPercent()}% off.` },
          { step: '3', title: 'Proforma or Checkout', desc: 'Download or email a PDF Proforma Invoice, or proceed straight to checkout.' },
          { step: '4', title: 'Fast EU delivery', desc: 'Free insured courier shipping on Bulk 3 (25+ units) and above.' },
        ].map((item) => (
          <div
            key={item.step}
            className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5 space-y-2"
          >
            <div className="w-8 h-8 rounded-full bg-[#04928F]/15 text-[#04928F] font-extrabold text-sm flex items-center justify-center">
              {item.step}
            </div>
            <h3 className="font-bold text-[var(--color-text-primary)]">{item.title}</h3>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </section>

      {/* 4. BULK ORDER BUILDER */}
      <section id="bulk-builder" className="space-y-6 scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[var(--color-text-primary)] font-display">
              Bulk Order Builder
            </h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Enter quantities directly below. Only selected items (quantity &gt; 0) appear on your Proforma Invoice.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickPasteOpen((v) => !v)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-xs font-bold text-[var(--color-text-primary)] hover:border-[#04928F] transition-colors cursor-pointer"
            >
              Quick-Add SKUs / CSV
            </button>
            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setQuantities({})}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-muted)] hover:text-red-500 transition-colors cursor-pointer"
              >
                Clear Selection
              </button>
            )}
          </div>
        </div>

        {quickPasteOpen && (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-4 space-y-3">
            <label htmlFor="quick-sku-paste" className="block text-xs font-bold text-[var(--color-text-primary)]">
              Paste one SKU and quantity per line (e.g. <code>BG-DRV-001, 12</code>)
            </label>
            <textarea
              id="quick-sku-paste"
              rows={3}
              value={quickPasteText}
              onChange={(e) => setQuickPasteText(e.target.value)}
              placeholder={'BG-DRV-001, 12\nFR-ID-023, 25'}
              className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] p-3 text-xs text-[var(--color-text-primary)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleQuickPasteApply}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#04928F] text-white text-xs font-bold cursor-pointer"
              >
                Apply Quantities
              </button>
              <button
                type="button"
                onClick={() => setQuickPasteOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Search & Category filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by product name, SKU, or country..."
              aria-label="Search wholesale products"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[#04928F]"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="min-h-[44px] px-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-sm text-[var(--color-text-primary)]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Product selection list */}
          <div className="lg:col-span-2 space-y-3">
            {filteredProducts.map((product) => {
              const qty = quantities[product.id] || 0;
              const line = orderCalc.lines.find((l) => l.productId === product.id);
              const unitCents = line ? line.unitPriceCents : Math.round(product.priceEUR * 100);
              const lineTotalCents = line ? line.lineTotalCents : 0;

              return (
                <div
                  key={product.id}
                  className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    qty > 0
                      ? 'border-[#04928F] bg-[#04928F]/5'
                      : 'border-[var(--color-border)] bg-[var(--color-bg-secondary)]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      width={56}
                      height={56}
                      loading="lazy"
                      className="w-14 h-14 rounded-xl object-cover border border-[var(--color-border)] shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-bold text-[var(--color-text-primary)] truncate">
                        {product.name}
                      </div>
                      <div className="text-xs text-[var(--color-text-muted)]">
                        SKU: {product.sku} · {product.originFlag} {product.originCountry} · Stock: {product.totalStock}
                      </div>
                      <div className="text-xs font-semibold text-[#04928F]">
                        {formatCentsEUR(unitCents)} / unit
                        {line && line.discountPercent > 0 && (
                          <span className="ml-2 text-emerald-600 dark:text-emerald-400">
                            ({line.tier.label} · -{line.discountPercent}%)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${product.name}`}
                        onClick={() => setProductQty(product.id, qty - 1, product.totalStock)}
                        className="w-11 h-11 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] font-bold text-[var(--color-text-primary)] hover:border-[#04928F] cursor-pointer"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={product.totalStock}
                        step={1}
                        aria-label={`Quantity for ${product.name}`}
                        value={qty}
                        onChange={(e) => setProductQty(product.id, Number(e.target.value), product.totalStock)}
                        className="w-16 min-h-[44px] text-center rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm font-bold text-[var(--color-text-primary)]"
                      />
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${product.name}`}
                        onClick={() => setProductQty(product.id, qty + 1, product.totalStock)}
                        className="w-11 h-11 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] font-bold text-[var(--color-text-primary)] hover:border-[#04928F] cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <div className="w-24 text-right">
                      <div className="text-sm font-extrabold text-[var(--color-text-primary)]">
                        {formatCentsEUR(lineTotalCents)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Running Order Summary */}
          <aside className="lg:sticky lg:top-24 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[var(--color-text-primary)]">
                Wholesale Order Summary
              </h3>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#04928F]/15 text-[#04928F]">
                {orderCalc.activeTierLabel}
              </span>
            </div>

            <div className="space-y-2 text-sm" aria-live="polite">
              <div className="flex justify-between text-[var(--color-text-muted)]">
                <span>Selected Lines / Units</span>
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {orderCalc.lines.length} items · {orderCalc.totalUnits} units
                </span>
              </div>
              <div className="flex justify-between text-[var(--color-text-muted)]">
                <span>Retail Subtotal</span>
                <span>{formatCentsEUR(orderCalc.retailSubtotalCents)}</span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                <span>You Save</span>
                <span>-{formatCentsEUR(orderCalc.totalSavingsCents)}</span>
              </div>
              <div className="flex justify-between text-[var(--color-text-muted)]">
                <span>Bulk Shipping</span>
                <span>{orderCalc.qualifiesForFreeBulkShipping ? 'Free (Bulk Tier)' : 'Calculated at checkout'}</span>
              </div>
              <div className="pt-3 border-t border-[var(--color-border)] flex justify-between text-base font-black text-[var(--color-text-primary)]">
                <span>Estimated Total</span>
                <span className="text-[#04928F]">{formatCentsEUR(orderCalc.wholesaleSubtotalCents)}</span>
              </div>
            </div>

            {orderCalc.nextTierNudge && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-xs text-amber-700 dark:text-amber-300 font-medium">
                Add <strong>{orderCalc.nextTierNudge.unitsNeeded} more unit{orderCalc.nextTierNudge.unitsNeeded > 1 ? 's' : ''}</strong> to unlock{' '}
                <strong>{orderCalc.nextTierNudge.nextTier.label} ({orderCalc.nextTierNudge.discountPercent}% off)</strong> and save an extra{' '}
                <strong>{formatCentsEUR(orderCalc.nextTierNudge.savingsPerUnitCents)}</strong> per unit.
              </div>
            )}

            {!isSelectionValid && (
              <div className="rounded-xl bg-[var(--color-bg-primary)] border border-[var(--color-border)] p-3 text-xs text-[var(--color-text-muted)]">
                {orderCalc.lines.length === 0
                  ? `Select products (${config.globalMoq}+ total units) to create your invoice or checkout.`
                  : orderCalc.hasStockIssues
                  ? 'One or more quantities exceed available stock.'
                  : `Add ${Math.max(0, config.globalMoq - orderCalc.totalUnits)} more units to meet the ${config.globalMoq}-unit wholesale MOQ.`}
              </div>
            )}

            {/* Optional Buyer Info for Proforma Invoice */}
            <div>
              <button
                type="button"
                onClick={() => setShowBuyerDetails((v) => !v)}
                className="text-xs font-semibold text-[#04928F] hover:underline cursor-pointer"
              >
                {showBuyerDetails ? '− Hide buyer / company details' : '+ Add buyer / company details for invoice'}
              </button>
              {showBuyerDetails && (
                <div className="mt-3 space-y-2">
                  <input
                    type="text"
                    placeholder="Contact Name"
                    value={buyerInfo.name}
                    onChange={(e) => setBuyerInfo((p) => ({ ...p, name: e.target.value }))}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Company / Organization"
                    value={buyerInfo.company}
                    onChange={(e) => setBuyerInfo((p) => ({ ...p, company: e.target.value }))}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-xs"
                  />
                  <input
                    type="text"
                    placeholder="VAT / Tax ID (Optional)"
                    value={buyerInfo.taxId}
                    onChange={(e) => setBuyerInfo((p) => ({ ...p, taxId: e.target.value }))}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-xs"
                  />
                  <input
                    type="text"
                    placeholder="PO Number (Optional)"
                    value={buyerInfo.poNumber}
                    onChange={(e) => setBuyerInfo((p) => ({ ...p, poNumber: e.target.value }))}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-xs"
                  />
                </div>
              )}
            </div>

            {downloadError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-600 dark:text-red-400 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{downloadError}</span>
              </div>
            )}

            {/* Required Action Order: 1. Get a Quote on WhatsApp (primary), 2. Download your invoice, 3. Send invoice by email */}
            <div className="space-y-2.5">
              {isSelectionValid ? (
                <a
                  href={`${WHATSAPP_URL}?text=${encodeURIComponent(
                    [
                      'Hello Eudossier Wholesale Desk, I would like to request a quote for:',
                      ...orderCalc.lines.map(
                        (l) =>
                          `• ${l.name} (${l.sku}) x${l.quantity} — ${formatCentsEUR(l.unitPriceCents)}/unit (${l.tier.label})`
                      ),
                      `Total Units: ${orderCalc.totalUnits}`,
                      `Estimated Total: ${formatCentsEUR(orderCalc.wholesaleSubtotalCents)} (Saved ${formatCentsEUR(orderCalc.totalSavingsCents)})`,
                      buyerInfo.company ? `Company: ${buyerInfo.company}` : null,
                    ]
                      .filter(Boolean)
                      .join('\n')
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackWholesaleEvent('wholesale_whatsapp_quote', { totalUnits: orderCalc.totalUnits })}
                  className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#25D366] hover:bg-[#1ebe57] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Get a Quote on WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#25D366] opacity-45 cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Get a Quote on WhatsApp</span>
                </button>
              )}

              <button
                type="button"
                disabled={!isSelectionValid || isDownloading}
                onClick={handleDownloadInvoice}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] hover:border-[#04928F] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--color-text-primary)] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#04928F]" />
                <span>{isDownloading ? 'Generating PDF...' : 'Download your invoice'}</span>
              </button>

              <button
                ref={emailTriggerRef}
                type="button"
                disabled={!isSelectionValid}
                onClick={() => {
                  setEmailSuccess(null);
                  setEmailError(null);
                  setIsEmailModalOpen(true);
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] hover:border-[#04928F] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--color-text-primary)] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4 text-[#04928F]" />
                <span>Send invoice by email</span>
              </button>

              {config.invoice.allowSpreadsheetExport && (
                <button
                  type="button"
                  disabled={!isSelectionValid}
                  onClick={handleExportCsv}
                  className="w-full py-1.5 text-xs font-semibold text-[var(--color-text-muted)] hover:text-[#04928F] disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export items as Excel (CSV)</span>
                </button>
              )}
            </div>

            {hasComplianceRestrictedSelected && selectedItems.length > 0 && (
              <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
                Note: Items under compliance review can be quoted via Proforma Invoice, Email, or WhatsApp before settlement.
              </p>
            )}
          </aside>
        </div>
      </section>

      {/* 5. BENEFITS & TRUST */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-2">
          <ShieldCheck className="w-6 h-6 text-[#04928F]" />
          <h3 className="font-bold text-[var(--color-text-primary)]">GDPR & EU Compliance</h3>
          <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
            Strict Regulation (EU) 2016/679 data handling. Read our{' '}
            <Link to="/privacy" className="text-[#04928F] hover:underline">
              Privacy & Returns Policy
            </Link>
            .
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-2">
          <Truck className="w-6 h-6 text-[#04928F]" />
          <h3 className="font-bold text-[var(--color-text-primary)]">Multi-Hub EU Dispatch</h3>
          <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
            Fulfilled from Frankfurt (DE-01), Amsterdam (NL-02), and Lyon (FR-03) with tracked courier delivery.
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 space-y-2">
          <CheckCircle className="w-6 h-6 text-[#04928F]" />
          <h3 className="font-bold text-[var(--color-text-primary)]">Server-Verified Pricing</h3>
          <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
            Every Proforma Invoice is validated on our server and includes a 7-day resume link to restore your exact selection.
          </p>
        </div>
      </section>

      {/* 6. LARGE-ORDER INQUIRY FORM + WHATSAPP */}
      <section
        id="large-order-inquiry"
        className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-5 gap-8"
      >
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-2xl font-extrabold text-[var(--color-text-primary)] font-display">
            Custom Quotes for 500+ Units
          </h2>
          <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
            Need bespoke volume pricing, institutional procurement terms, or dedicated logistics coordination? Send an inquiry or message our wholesale desk directly on WhatsApp.
          </p>
          <a
            href={`${WHATSAPP_URL}?text=${encodeURIComponent('Hello Eudossier Wholesale Desk, I would like to inquire about a large bulk order (500+ units).')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe57] text-white font-bold px-5 py-3 text-sm shadow-md transition-colors"
          >
            <span>Chat on WhatsApp</span>
          </a>
          <p className="text-xs text-[var(--color-text-muted)]">
            Or email us directly at{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#04928F] hover:underline font-semibold">
              {CONTACT_EMAIL}
            </a>
          </p>
        </div>

        <form onSubmit={handleInquirySubmit} className="lg:col-span-3 space-y-4">
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={inquiryForm.honeypot}
            onChange={(e) => setInquiryForm((p) => ({ ...p, honeypot: e.target.value }))}
            className="hidden"
            aria-hidden="true"
          />
          {inquirySuccess ? (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-6 text-sm text-emerald-700 dark:text-emerald-300">
              <strong>Inquiry Received!</strong> Our wholesale desk will respond to {inquiryForm.email} shortly.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Your Name *"
                  value={inquiryForm.name}
                  onChange={(e) => setInquiryForm((p) => ({ ...p, name: e.target.value }))}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder="Business Email *"
                  value={inquiryForm.email}
                  onChange={(e) => setInquiryForm((p) => ({ ...p, email: e.target.value }))}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
                />
                <input
                  type="tel"
                  placeholder="Phone / WhatsApp (Optional)"
                  value={inquiryForm.phone}
                  onChange={(e) => setInquiryForm((p) => ({ ...p, phone: e.target.value }))}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
                />
                <input
                  type="text"
                  placeholder="Estimated Quantity (e.g. 500+)"
                  value={inquiryForm.estimatedQuantity}
                  onChange={(e) => setInquiryForm((p) => ({ ...p, estimatedQuantity: e.target.value }))}
                  className="min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
                />
              </div>
              <textarea
                rows={3}
                required
                placeholder="Tell us which products, target countries, and delivery timeline you need *"
                value={inquiryForm.message}
                onChange={(e) => setInquiryForm((p) => ({ ...p, message: e.target.value }))}
                className="w-full p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
              />
              {inquiryError && <div className="text-xs text-red-500">{inquiryError}</div>}
              <button
                type="submit"
                disabled={inquirySending}
                className="min-h-[44px] px-6 py-3 rounded-xl bg-[#04928F] hover:bg-[#037c7a] text-white font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                {inquirySending ? 'Sending Inquiry...' : 'Submit Wholesale Inquiry'}
              </button>
            </>
          )}
        </form>
      </section>

      {/* 7. EDITORIAL CONTENT & FAQ */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        <article className="space-y-4 text-sm text-[var(--color-text-secondary)] leading-relaxed">
          <h2 className="text-2xl font-extrabold text-[var(--color-text-primary)] font-display">
            How Eudossier Wholesale Pricing Works
          </h2>
          <p>
            The Eudossier Wholesale &amp; Bulk Ordering programme is built for compliance teams, training institutes, verification laboratories, and European partners ordering multiple document specimens or administrative dossier packages at once. Rather than negotiating individual quotes for every order, our automated tier ladder lowers your per-unit cost as soon as your combined selection reaches {config.globalMoq} units.
          </p>
          <p>
            With whole-cart mix-and-match enabled, you can combine items across Passports, Identity Cards, Driver Licenses, and Residence Permits in a single order. Every quantity threshold unlocks a deeper percentage reduction while protecting consistent quality and insured fulfillment from our EU logistics hubs.
          </p>
          <p>
            When internal procurement approval is required before payment, our Bulk Order Builder generates an official PDF Proforma Invoice containing only your selected SKUs, exact unit pricing, tier savings, and a secure 7-day resume link so your team can complete settlement whenever ready.
          </p>
        </article>

        <div className="space-y-4">
          <h2 className="text-2xl font-extrabold text-[var(--color-text-primary)] font-display">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {WHOLESALE_FAQS.map((faq) => (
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
        </div>
      </section>

      {/* Send Invoice by Email Dialog */}
      {isEmailModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-invoice-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsEmailModalOpen(false);
              emailTriggerRef.current?.focus();
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="email-invoice-title" className="text-lg font-extrabold text-[var(--color-text-primary)]">
                Send Proforma Invoice by Email
              </h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={() => {
                  setIsEmailModalOpen(false);
                  emailTriggerRef.current?.focus();
                }}
                className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {emailSuccess ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-sm text-emerald-700 dark:text-emerald-300">
                  {emailSuccess}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsEmailModalOpen(false);
                    emailTriggerRef.current?.focus();
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#04928F] text-white font-bold text-sm cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleEmailInvoiceSubmit} className="space-y-3">
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={emailForm.honeypot}
                  onChange={(e) => setEmailForm((p) => ({ ...p, honeypot: e.target.value }))}
                  className="hidden"
                  aria-hidden="true"
                />
                <div>
                  <label htmlFor="invoice-email-input" className="block text-xs font-bold mb-1">
                    Email address *
                  </label>
                  <input
                    id="invoice-email-input"
                    type="email"
                    required
                    autoFocus
                    value={emailForm.email}
                    onChange={(e) => setEmailForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="procurement@company.eu"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="invoice-name-input" className="block text-xs font-bold mb-1">
                    Name (optional)
                  </label>
                  <input
                    id="invoice-name-input"
                    type="text"
                    value={emailForm.name}
                    onChange={(e) => setEmailForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="invoice-note-input" className="block text-xs font-bold mb-1">
                    Note (optional)
                  </label>
                  <textarea
                    id="invoice-note-input"
                    rows={2}
                    value={emailForm.note}
                    onChange={(e) => setEmailForm((p) => ({ ...p, note: e.target.value }))}
                    className="w-full p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-sm"
                  />
                </div>
                <label className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailForm.sendCopyToStore}
                    onChange={(e) => setEmailForm((p) => ({ ...p, sendCopyToStore: e.target.checked }))}
                    className="mt-0.5"
                  />
                  <span>
                    Send a copy of this request to {SITE_NAME} so they can contact me about this order.
                  </span>
                </label>

                {emailError && <div className="text-xs text-red-500">{emailError}</div>}

                <button
                  type="submit"
                  disabled={isEmailSending}
                  className="w-full min-h-[44px] rounded-xl bg-[#04928F] hover:bg-[#037c7a] text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {isEmailSending ? 'Sending Invoice...' : 'Send Proforma Invoice'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default WholesalePage;
