import { useEffect, useState, useCallback } from 'react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [justReconnected, setJustReconnected] = useState(false);
  const [isOfflineReady, setIsOfflineReady] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [updateHandler, setUpdateHandler] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let offlineReadyTimer: ReturnType<typeof setTimeout> | null = null;

    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => setJustReconnected(false), 3500);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
    };

    const handleOfflineReady = () => {
      setIsOfflineReady(true);
      if (offlineReadyTimer) clearTimeout(offlineReadyTimer);
      offlineReadyTimer = setTimeout(() => setIsOfflineReady(false), 4500);
    };

    const handleNeedRefresh = (event: Event) => {
      const customEvent = event as CustomEvent<{ updateSW?: (reloadPage?: boolean) => Promise<void> }>;
      if (customEvent.detail?.updateSW) {
        setUpdateHandler(() => customEvent.detail.updateSW!);
      }
      setNeedsRefresh(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pwa:offline-ready', handleOfflineReady);
    window.addEventListener('pwa:need-refresh', handleNeedRefresh);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pwa:offline-ready', handleOfflineReady);
      window.removeEventListener('pwa:need-refresh', handleNeedRefresh);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (offlineReadyTimer) clearTimeout(offlineReadyTimer);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    if (updateHandler) {
      await updateHandler(true);
    } else {
      window.location.reload();
    }
  }, [updateHandler]);

  const dismissOfflineReady = useCallback(() => setIsOfflineReady(false), []);
  const dismissRefresh = useCallback(() => setNeedsRefresh(false), []);

  return {
    isOnline,
    justReconnected,
    isOfflineReady,
    needsRefresh,
    applyUpdate,
    dismissOfflineReady,
    dismissRefresh,
  };
}
