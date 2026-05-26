import { useEffect, useState } from 'react';

export type Breakpoint = 'mobile' | 'tablet' | 'desktop';

function readBreakpoint(): Breakpoint {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

/**
 * Subscribe to the viewport breakpoint. Updates on window resize. Used by the
 * shell layout to decide whether to render sidebar+conversation side-by-side
 * (desktop), overlay sidebar over content (tablet), or stack them with a
 * "back" button (mobile).
 */
export function useViewport(): Breakpoint {
  const [bp, setBp] = useState<Breakpoint>(readBreakpoint);
  useEffect(() => {
    const onResize = () => setBp(readBreakpoint());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return bp;
}
