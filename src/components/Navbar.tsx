import React from 'react';
import { 
  ShoppingBag, 
  ShieldCheck, 
  Globe, 
  Store, 
  Search,
  Sun,
  Moon,
  Mail,
  BookOpen,
  Layers,
  Sparkles
} from 'lucide-react';
import { getPromoLifecycleState } from '../utils/promoEngine';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useStore } from '../context/StoreContext';
import { useTheme } from '../context/ThemeContext';
import { SITE_NAME, NAV_SUBTITLE } from '../brand';
import { SUPPORTED_LOCALES } from '../i18n/languages';

export const Navbar: React.FC = () => {
  const { 
    cart, 
    setIsLanguageModalOpen,
    searchQuery,
    setSearchQuery,
  } = useStore();

  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation('common');
  const location = useLocation();
  const navigate = useNavigate();
  const currentLocale = SUPPORTED_LOCALES.find(
    (l) => l.code === (i18n.language || 'en').split('-')[0]
  ) || SUPPORTED_LOCALES[0];

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const isCatalogue = location.pathname.startsWith('/catalogue');
  const isHome = location.pathname === '/';
  const isWholesale = location.pathname.startsWith('/wholesale');
  const isDeals = location.pathname.startsWith('/deals');
  const isPromoActive = getPromoLifecycleState() === 'active';
  const isBlog = location.pathname.startsWith('/blog');
  const isContact = location.pathname === '/contact';

  return (
    <header className="sticky top-0 z-40 bg-[var(--color-bg-secondary)]/95 backdrop-blur-md border-b border-[var(--color-border)] text-[var(--color-text-primary)] shadow-lg transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-18 py-3">
          
          <div className="flex items-center space-x-3">
            <Link 
              to="/"
              className="flex items-center space-x-2 text-left group transition-all"
            >
              <img src="/logo.png" alt="EUDossier@" className="w-10 h-10 rounded-xl shadow-md group-hover:scale-105 transition-transform object-contain" />
              <div>
                <div className="flex items-center space-x-1.5">
                  <span className="font-extrabold text-xl tracking-tight text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-500)] transition-colors font-display">
                    {SITE_NAME}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider bg-[var(--color-accent-800)]/60 text-[var(--color-accent-200)] border border-[var(--color-accent-700)]/50 px-1.5 py-0.5 rounded">
                    EU
                  </span>
                </div>
                <p className="text-xs text-[var(--color-text-muted)] hidden sm:block">
                  {NAV_SUBTITLE}
                </p>
              </div>
            </Link>
          </div>

          {isCatalogue && (
            <div className="hidden md:flex flex-1 max-w-md mx-6 relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
              <input
                type="text"
                placeholder={t('nav.searchPlaceholder')}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--color-bg-input)] text-xs text-[var(--color-text-primary)] pl-10 pr-4 py-2 rounded-xl border border-[var(--color-border)] focus:outline-none focus:border-[var(--color-accent-500)] focus:ring-1 focus:ring-[var(--color-accent-500)] placeholder-[var(--color-text-muted)] transition-all shadow-inner"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                >
                  {t('nav.clear')}
                </button>
              )}
            </div>
          )}

          <div className="flex items-center space-x-2 sm:space-x-3">
            
            <div className="hidden md:flex bg-[var(--color-bg-tertiary)] p-1 rounded-xl border border-[var(--color-border)] items-center space-x-1">
              <Link
                to="/"
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isHome
                    ? 'bg-[var(--color-accent-600)] text-white shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-card-hover)]'
                }`}
              >
                <span>{t('nav.home')}</span>
              </Link>
              <Link
                to="/catalogue"
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isCatalogue
                    ? 'bg-[var(--color-accent-600)] text-white shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-card-hover)]'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                <span>{t('nav.catalogue')}</span>
              </Link>
              <Link
                to="/wholesale"
                onClick={() => {
                  try {
                    (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.('event', 'wholesale_nav_click', { location: 'navbar' });
                  } catch {}
                }}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  isWholesale
                    ? 'bg-[#04928F] text-white shadow-sm'
                    : 'bg-[#04928F]/10 text-[#04928F] dark:text-emerald-300 border border-[#04928F]/25 hover:bg-[#04928F]/20'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Wholesale</span>
              </Link>
              {isPromoActive && (
                <Link
                  to="/deals"
                  className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    isDeals
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Winter Offers</span>
                </Link>
              )}
              <Link
                to="/blog"
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isBlog
                    ? 'bg-[var(--color-accent-600)] text-white shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-card-hover)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{t('nav.guides', 'Guides & Laws')}</span>
              </Link>
              <Link
                to="/contact"
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isContact
                    ? 'bg-[var(--color-accent-600)] text-white shadow-sm'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-card-hover)]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{t('nav.contact')}</span>
              </Link>
            </div>

            <button
              onClick={() => setIsLanguageModalOpen(true)}
              className="flex items-center space-x-1.5 bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-bg-card-hover)] border border-[var(--color-border)] text-[var(--color-text-secondary)] px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors"
              title={t('nav.changeLanguage')}
            >
              <span className="text-sm">{currentLocale.flag}</span>
              <span className="hidden lg:inline uppercase">{currentLocale.code}</span>
              <Globe className="w-3.5 h-3.5 text-[var(--color-text-muted)]" />
            </button>

            <Link
              to="/privacy"
              className="flex items-center space-x-1.5 bg-[var(--color-bg-tertiary)] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-[var(--color-border)] hover:border-emerald-500/50 text-[var(--color-text-secondary)] hover:text-emerald-600 dark:hover:text-emerald-300 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all"
              title="GDPR Data Privacy Controls & DSAR Export"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className="hidden md:inline">{t('nav.gdpr')}</span>
            </Link>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
              title="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              onClick={() => navigate('/cart')}
              className="relative flex items-center space-x-1.5 bg-[var(--color-accent-600)] hover:bg-[var(--color-accent-500)] text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">{t('nav.cart')}</span>
              {totalCartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 bg-rose-500 text-white text-[10px] font-black w-4.5 h-4.5 rounded-full flex items-center justify-center border-2 border-[var(--color-bg-secondary)]">
                  {totalCartCount}
                </span>
              )}
            </button>

          </div>
        </div>
      </div>
    </header>
  );
};
