import { useEffect, useRef, useState } from 'react';
import { cn } from '@/shared/utils/cn';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export type GoogleAdPlacement = 'templates-top' | 'templates-bottom' | `templates-infeed-${number}`;

export interface GoogleAdSlotProps {
  placement: GoogleAdPlacement;
  slotId?: string;
  format?: 'auto' | 'horizontal' | 'fluid' | 'autorelaxed';
  layoutKey?: string;
  className?: string;
}

const ADSENSE_SCRIPT_ID = 'froggie-google-adsense-script';

function resolveClientId(): string {
  const raw = (import.meta.env?.VITE_ADSENSE_CLIENT_ID as string | undefined)?.trim() ?? '';
  return /^ca-pub-\d{8,}$/i.test(raw) ? raw : '';
}

function resolveDefaultSlotId(placement: GoogleAdPlacement): string {
  if (placement === 'templates-top') {
    return (import.meta.env?.VITE_ADSENSE_TEMPLATES_TOP_SLOT as string | undefined)?.trim() ?? '';
  }
  if (placement === 'templates-bottom') {
    return (import.meta.env?.VITE_ADSENSE_TEMPLATES_BOTTOM_SLOT as string | undefined)?.trim() ?? '';
  }
  return (import.meta.env?.VITE_ADSENSE_TEMPLATES_INFEED_SLOT as string | undefined)?.trim() ?? '';
}

function ensureAdSenseScriptLoaded(clientId: string): void {
  if (!clientId || typeof document === 'undefined') return;
  if (document.getElementById(ADSENSE_SCRIPT_ID)) return;
  const existing = document.querySelector<HTMLScriptElement>(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]',
  );
  if (existing) return;

  const script = document.createElement('script');
  script.id = ADSENSE_SCRIPT_ID;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  document.head.appendChild(script);
}

/**
 * Google AdSense & Auto-Ads placement container that stays collapsed while unfilled
 * and smoothly arranges filled horizontal / in-feed / multiplex ads without breaking CSS grids.
 */
export function GoogleAdSlot({
  placement,
  slotId,
  format = 'auto',
  layoutKey,
  className,
}: GoogleAdSlotProps) {
  const containerRef = useRef<HTMLElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const pushedRef = useRef(false);
  const [hasFilledAd, setHasFilledAd] = useState(false);

  const clientId = resolveClientId();
  const effectiveSlotId = (slotId ?? resolveDefaultSlotId(placement)).trim();
  const canRenderManualUnit = Boolean(clientId && effectiveSlotId);

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const inspectFillState = () => {
      const ins = insRef.current;
      const adStatus = ins?.getAttribute('data-ad-status');
      if (adStatus === 'unfilled') {
        setHasFilledAd(false);
        return;
      }
      if (adStatus === 'filled') {
        setHasFilledAd(true);
        return;
      }
      const hasInjectedFrame = Boolean(
        host.querySelector('iframe, .google-auto-placed, ins.adsbygoogle[data-adsbygoogle-status="done"]'),
      );
      setHasFilledAd(hasInjectedFrame);
    };

    inspectFillState();
    const observer = new MutationObserver(inspectFillState);
    observer.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-ad-status', 'data-adsbygoogle-status', 'style'],
    });
    return () => observer.disconnect();
  }, [canRenderManualUnit, effectiveSlotId]);

  useEffect(() => {
    if (!canRenderManualUnit || pushedRef.current) return;
    ensureAdSenseScriptLoaded(clientId);
    pushedRef.current = true;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignore AdSense queue failures when ad blockers prevent script initialization
    }
  }, [canRenderManualUnit, clientId, effectiveSlotId]);

  return (
    <aside
      ref={containerRef}
      data-froggie-ad-zone={placement}
      aria-label="Sponsored advertisement"
      className={cn(
        'w-full max-w-full overflow-hidden transition-all duration-200',
        hasFilledAd
          ? 'my-2 rounded-xl border border-light-outline-variant/55 dark:border-dark-outline-variant/55 bg-light-surface-container-lowest/85 dark:bg-dark-surface-container/60 px-3 sm:px-4 py-2.5 flex flex-col items-center justify-center gap-1.5 shadow-xs'
          : 'h-0 m-0 p-0 border-0 opacity-0 pointer-events-none',
        className,
      )}
    >
      {hasFilledAd ? (
        <span className="font-label text-[10px] uppercase tracking-[0.14em] text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/75">
          Advertisement
        </span>
      ) : null}

      {canRenderManualUnit ? (
        <ins
          ref={insRef}
          className="adsbygoogle block w-full max-w-[970px] mx-auto text-center"
          style={{ display: 'block', minHeight: hasFilledAd ? '90px' : '0px' }}
          data-ad-client={clientId}
          data-ad-slot={effectiveSlotId}
          data-ad-format={format}
          {...(layoutKey ? { 'data-ad-layout-key': layoutKey } : {})}
          data-full-width-responsive="true"
        />
      ) : null}
    </aside>
  );
}
