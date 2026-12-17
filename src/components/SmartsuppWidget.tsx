import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export const SMARTSUPP_KEY: string =
  import.meta.env.VITE_SMARTSUPP_KEY || '0bdb3fb9e0920fff6f5fa54237b5821e00ff112f';

export const SMARTSUPP_MOBILE_OFFSET_Y: number = Number.parseInt(
  import.meta.env.VITE_SMARTSUPP_MOBILE_OFFSET_Y || '110',
  10
);

export const isSmartsuppConfigured: boolean = Boolean(SMARTSUPP_KEY);

/**
 * Programmatically open the Smartsupp live chat window.
 */
export const openSmartsuppChat = (): void => {
  if (typeof window !== 'undefined' && typeof window.smartsupp === 'function') {
    try {
      window.smartsupp('chat:show');
      window.smartsupp('chat:open');
    } catch {
      // Ignore if script is still initializing
    }
  }
};

/**
 * Toggle / close the Smartsupp chat widget.
 */
export const closeSmartsuppChat = (): void => {
  if (typeof window !== 'undefined' && typeof window.smartsupp === 'function') {
    try {
      window.smartsupp('chat:close');
    } catch {
      // Ignore if script is still initializing
    }
  }
};

export const SmartsuppWidget: React.FC = () => {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (!isSmartsuppConfigured || typeof window === 'undefined') return;

    window._smartsupp = window._smartsupp || {};
    window._smartsupp.key = SMARTSUPP_KEY;

    // Reinforce mobile offset on DOM elements if needed so the widget clears mobile bottom nav
    const mobileY = Number.isNaN(SMARTSUPP_MOBILE_OFFSET_Y)
      ? 110
      : Math.max(SMARTSUPP_MOBILE_OFFSET_Y, 100);

    const enforceMobileOffset = () => {
      if (typeof window === 'undefined' || window.innerWidth > 768) return;
      const selector = '#chat-application, div[id^="smartsupp"], iframe[src*="smartsupp"]';
      const elements = document.querySelectorAll<HTMLElement>(selector);
      elements.forEach(el => {
        const height = el.offsetHeight || 0;
        if (height > 0 && height < 300) {
          el.style.setProperty('bottom', `calc(${mobileY}px + env(safe-area-inset-bottom, 0px))`, 'important');
        }
      });
    };

    const observer = new MutationObserver(() => {
      enforceMobileOffset();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Inject Smartsupp loader only if not already loaded by index.html
    const existingScript = document.querySelector('script[src*="smartsuppchat.com/loader.js"]');
    if (!existingScript && !window.smartsupp) {
      const o: ((...args: any[]) => void) & { _?: any[] } = function (...args: any[]) {
        o._?.push(args);
      };
      o._ = [];
      window.smartsupp = o;

      const c = document.createElement('script');
      c.type = 'text/javascript';
      c.charset = 'utf-8';
      c.async = true;
      c.src = 'https://www.smartsuppchat.com/loader.js?';

      const s = document.getElementsByTagName('script')[0];
      if (s && s.parentNode) {
        s.parentNode.insertBefore(c, s);
      } else {
        document.head.appendChild(c);
      }
    }

    return () => {
      observer.disconnect();
    };
  }, []);

  // Hide Smartsupp widget on admin routes, show on storefront routes
  useEffect(() => {
    if (!isSmartsuppConfigured || typeof window === 'undefined' || typeof window.smartsupp !== 'function') {
      return;
    }

    try {
      if (isAdmin) {
        window.smartsupp('chat:hide');
      } else {
        window.smartsupp('chat:show');
      }
    } catch {
      // ignore
    }
  }, [isAdmin]);

  return null;
};
