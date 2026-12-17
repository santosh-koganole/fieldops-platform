import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * main -> renderer IPC: the main process asks the UI to navigate (e.g. a notification was clicked).
 * Returning the unsubscribe function from the effect removes the listener on unmount;
 * forgetting this is a classic Electron memory leak (listeners pile up on every re-mount).
 */
export function useDesktopNavigation(): void {
  const navigate = useNavigate();
  useEffect(() => window.fieldops.onNavigate((path) => navigate(path)), [navigate]);
}
