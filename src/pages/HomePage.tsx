import React from 'react';
import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { HeroBanner } from '../components/HeroBanner';
import { CategoryShowcase } from '../components/CategoryShowcase';
import { HomepageFeatured } from '../components/HomepageFeatured';
import { ProcessSection } from '../components/ProcessSection';
import { TrustSection } from '../components/TrustSection';
import { BuyerFaqSection } from '../components/BuyerFaqSection';
import { useSeoMeta } from '../utils/seo';
import { getMaxWholesaleDiscountPercent } from '../utils/wholesalePricing';

const HomePage: React.FC = () => {
  useSeoMeta({
    title: 'Eudossier — European Document Services & Dossier Solutions',
    description: 'Explore European document information, administrative guidance and dossier preparation resources.',
    canonical: 'https://eudossier.eu/',
  });

  return (
    <>
      <HeroBanner />
      <CategoryShowcase />
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-6">
        <div className="rounded-2xl border border-[#04928F]/30 bg-gradient-to-r from-[#04928F]/15 via-[#04928F]/10 to-transparent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#04928F]">
              <Layers className="w-4 h-4" />
              <span>Wholesale &amp; Institutional Bulk Orders</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--color-text-primary)] font-display">
              Order 6+ Units &amp; Save Up to {getMaxWholesaleDiscountPercent()}% Per Unit
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-text-muted)] max-w-2xl">
              Mix and match across the European catalogue, calculate instant bulk pricing, and download or email a PDF Proforma Invoice before checkout.
            </p>
          </div>
          <Link
            to="/wholesale"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-xl bg-[#04928F] hover:bg-[#037c7a] text-white font-bold text-sm whitespace-nowrap shadow-md transition-colors"
          >
            Open Wholesale Builder →
          </Link>
        </div>
      </section>
      <HomepageFeatured />
      <BuyerFaqSection />
      <ProcessSection />
      <TrustSection />
    </>
  );
};

export default HomePage;
