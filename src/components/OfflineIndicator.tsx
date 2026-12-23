import React from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatCacheTimestamp } from '../lib/catalogCache';

interface OfflineIndicatorProps {
  isUsingCache?: boolean;
  cachedAtIso?: string | null;
  onRetry?: () => void;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  isUsingCache = false,
  cachedAtIso = null,
  onRetry,
}) => {
  const isOnline = useOnlineStatus();

  if (isOnline && !isUsingCache) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 md:max-w-md z-50 flex items-start gap-2.5 rounded-xl bg-[#0B2545] px-4 py-3 text-xs font-medium text-white shadow-lg border border-white/10"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-white">
          {!isOnline
            ? 'Sem ligação à internet'
            : 'A mostrar cópia guardada no dispositivo'}
        </p>
        <p className="mt-0.5 text-white/80 leading-snug">
          Os preços guardados{cachedAtIso ? ` (${formatCacheTimestamp(cachedAtIso)})` : ''} podem
          estar desatualizados e não devem ser considerados atuais. Confirme sempre na loja física.
        </p>
      </div>
      {isOnline && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Atualizar
        </button>
      )}
    </div>
  );
};
