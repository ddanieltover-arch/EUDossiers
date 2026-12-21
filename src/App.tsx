import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { StoreProvider, useStore } from './context/StoreContext';
import { TopTicker } from './components/TopTicker';
import { Navbar } from './components/Navbar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { CartDrawer } from './components/CartDrawer';
import { OrderSuccessModal } from './components/OrderSuccessModal';
import { LanguageModal } from './components/LanguageModal';
import { QuoteModal } from './components/QuoteModal';
import { GDPRBanner } from './components/GDPRBanner';
import { FloatingActions } from './components/FloatingActions';
import { SmartsuppWidget } from './components/SmartsuppWidget';
import { useAdminAuth } from './context/AdminAuthContext';
import { ShieldCheck, Globe, Euro, Warehouse, Heart } from 'lucide-react';
import { SITE_NAME, LEGAL_FOOTER } from './brand';
import { Link } from 'react-router-dom';

// Eager load primary landing page for zero-delay initial render
import HomePage from './pages/HomePage';

// Lazy-load secondary and admin routes to optimize initial bundle performance
const CataloguePage = lazy(() => import('./pages/CataloguePage'));
const ProductPage = lazy(() => import('./pages/ProductPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const BlogPage = lazy(() => import('./pages/BlogPage'));
const BlogPostPage = lazy(() => import('./pages/BlogPostPage'));
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage'));
const AdminPortalPage = lazy(() => import('./pages/AdminPortalPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
import { Navigate } from 'react-router-dom';
const WholesalePage = lazy(() => import('./pages/WholesalePage'));
const DealsPage = lazy(() => import('./pages/DealsPage'));

const RouteLoading: React.FC = () => (
  <div className="min-h-[50vh] flex items-center justify-center">
    <div className="w-8 h-8 border-3 border-[var(--color-accent-500)] border-t-transparent rounded-full animate-spin" />
  </div>
);

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

const AppContent: React.FC = () => {
  const { setIsLanguageModalOpen } = useStore();
  const { isAdminAuthenticated } = useAdminAuth();
  const { t, i18n } = useTranslation('common');
  const currentLang = (i18n.language || 'en').split('-')[0].toUpperCase();

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] flex flex-col font-sans selection:bg-[var(--color-accent-600)] selection:text-white transition-colors duration-200">
      
      <ScrollToTop />
      <TopTicker />
      <Navbar />

      <main className="flex-1 pb-20 md:pb-0">
        <Suspense fallback={<RouteLoading />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/catalogue" element={<CataloguePage />} />
            <Route path="/catalogue/:productSlug" element={<ProductPage />} />
            <Route path="/blog" element={<BlogPage />} />
            <Route path="/blog/:slug" element={<BlogPostPage />} />
            <Route path="/:lang/blog/:slug" element={<BlogPostPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/wholesale" element={<WholesalePage />} />
            <Route path="/deals" element={<DealsPage />} />
            <Route path="/winter-offers" element={<Navigate to="/deals" replace />} />
            <Route path="/admin" element={<AdminLoginPage />} />
            <Route path="/admin/portal" element={<AdminPortalPage />} />
          </Routes>
        </Suspense>
      </main>

      <CartDrawer />
      <OrderSuccessModal />
      <LanguageModal />
      <QuoteModal />
      <GDPRBanner />
      <FloatingActions />
      <SmartsuppWidget />
      <MobileBottomNav />

      <footer className="bg-[var(--color-bg-secondary)] border-t border-[var(--color-border)] text-[var(--color-text-muted)] py-12 mt-12 mb-16 md:mb-0 text-xs transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-8">
            
            <div className="space-y-3 sm:col-span-2 md:col-span-1 lg:col-span-1">
              <div className="flex items-center space-x-2">
                <span className="text-xl">🇪🇺</span>
                <span className="font-extrabold text-lg text-[var(--color-text-primary)] tracking-tight font-display">{SITE_NAME}</span>
              </div>
              <p className="text-[var(--color-text-muted)] leading-relaxed">
                {t('footer.tagline')}
              </p>
              <div className="pt-1">
                <Link to="/blog" className="text-xs font-semibold text-[var(--color-accent-500)] hover:underline inline-flex items-center space-x-1">
                  <span>Knowledge Center & Guides</span>
                  <span>→</span>
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-[var(--color-text-primary)] uppercase tracking-wider text-[11px]">National ID & Ausweise</h4>
              <ul className="space-y-1.5 text-[var(--color-text-muted)]">
                <li>
                  <Link to="/catalogue/registered-french-id-card-carte-nationale-didentite-cnie" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Französischer Ausweis (CNIe)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/registered-spanish-id-card-dni-electronico-4-0" className="hover:text-[var(--color-accent-500)] transition-colors">
                    DNIs reales (DNI 4.0 España)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/registered-belgian-id-card-eid" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Belgischer Ausweis (eID)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/italian-electronic-id-card-carta-didentita-cie" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Italian Electronic ID (CIE)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/german-eu-residence-permit-elektronischer-aufenthaltstitel-eat" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Echter Personalausweis (eAT)
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-[var(--color-text-primary)] uppercase tracking-wider text-[11px]">Führerschein & Permits</h4>
              <ul className="space-y-1.5 text-[var(--color-text-muted)]">
                <li>
                  <Link to="/catalogue/registered-german-drivers-license-eu-fuhrerschein" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Echten Führerschein kaufen
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/fast-track-eu-drivers-license-express-72-hour-fulfillment" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Führerschein kaufen Ausland
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/registered-spanish-drivers-license-carne-de-conducir" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Permis espagnol (Carné)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/registered-french-drivers-license-permis-de-conduire" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Permis de conduire France
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/authentic-us-drivers-license-real-id-compliant" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Duplicate Driver's License (US/EU)
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-[var(--color-text-primary)] uppercase tracking-wider text-[11px]">Passports & Travel</h4>
              <ul className="space-y-1.5 text-[var(--color-text-muted)]">
                <li>
                  <Link to="/catalogue/authentic-biometric-eu-passport-full-citizen-registration" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Pasaporte alemán (EU Passport)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/registered-swiss-biometric-passport-schweizer-pass-22" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Pasaporte suizo (Pass 22)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/original-registered-uk-passport-hm-passport-office" className="hover:text-[var(--color-accent-500)] transition-colors">
                    British Passport (HMPO)
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/registered-spanish-biometric-passport-pasaporte-espanol" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Pasaporte español registrado
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/registered-french-biometric-passport-passeport-biometrique" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Passeport biométrique France
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-[var(--color-text-primary)] uppercase tracking-wider text-[11px]">Financial & Compliance</h4>
              <ul className="space-y-1.5 text-[var(--color-text-muted)]">
                <li>
                  <Link to="/catalogue/verified-eu-bank-statement-and-financial-proof-package" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Extrait de compte & RIB
                  </Link>
                </li>
                <li>
                  <Link to="/catalogue/verified-eu-bank-statement-and-financial-proof-package" className="hover:text-[var(--color-accent-500)] transition-colors">
                    Financial Proof Package
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-emerald-500 transition-colors flex items-center space-x-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t('footer.dsar')}</span>
                  </Link>
                </li>
                <li>
                  <Link to="/privacy" className="hover:text-emerald-500 transition-colors">
                    {t('footer.forgotten')}
                  </Link>
                </li>
                <li>
                  <Link to="/wholesale" className="hover:text-[#04928F] transition-colors font-semibold">
                    Wholesale &amp; Bulk Orders
                  </Link>
                </li>
                <li>
                  <Link to="/deals" className="hover:text-[#04928F] transition-colors font-semibold">
                    Seasonal Offers
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-emerald-500 transition-colors flex items-center space-x-1">
                    <span>{t('footer.contactUs')}</span>
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-[var(--color-text-primary)] uppercase tracking-wider text-[11px]">{t('language.title')}</h4>
              <button
                onClick={() => setIsLanguageModalOpen(true)}
                className="bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-bg-card-hover)] text-[var(--color-text-secondary)] border border-[var(--color-border)] px-3 py-2 rounded-xl text-xs font-semibold transition-all w-full text-left flex items-center justify-between"
              >
                <span>{t('nav.changeLanguage')} ({currentLang})</span>
                <Globe className="w-4 h-4 text-[var(--color-accent-500)]" />
              </button>
              <ul className="space-y-1.5 text-[var(--color-text-muted)] pt-1">
                <li className="flex items-center space-x-1.5">
                  <Euro className="w-3.5 h-3.5 text-[var(--color-accent-500)]" />
                  <span>{t('footer.eurSettlement')}</span>
                </li>
                <li className="flex items-center space-x-1.5">
                  <Globe className="w-3.5 h-3.5 text-[var(--color-accent-500)]" />
                  <span>{t('footer.gdprCompliant')}</span>
                </li>
                <li className="flex items-center space-x-1.5">
                  <Warehouse className="w-3.5 h-3.5 text-[var(--color-accent-500)]" />
                  <span>{t('footer.warehouses')}</span>
                </li>
              </ul>
              <p className="text-[10px] text-[var(--color-text-muted)] pt-1">
                {t('footer.hosted')}
              </p>
            </div>

          </div>

          <div className="pt-8 border-t border-[var(--color-border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-4 text-[var(--color-text-muted)] text-[11px]">
            <div className="flex items-center space-x-3">
              <span>{LEGAL_FOOTER}</span>
            </div>
            <div className="flex items-center space-x-1 text-[var(--color-text-muted)]">
              <span>{t('footer.madeWith')}</span>
              <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
            </div>
          </div>

        </div>
      </footer>

    </div>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <AppContent />
      </StoreProvider>
    </BrowserRouter>
  );
}
