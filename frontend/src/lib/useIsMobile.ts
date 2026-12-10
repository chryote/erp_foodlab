import { useEffect, useState } from 'react';

const DESKTOP_BREAKPOINT = 1024;

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < DESKTOP_BREAKPOINT
  );

  useEffect(() => {
    const updateViewport = () => {
      setIsMobile(window.innerWidth < DESKTOP_BREAKPOINT);
    };

    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  return isMobile;
}
