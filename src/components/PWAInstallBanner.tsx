import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const DISMISS_KEY = 'precocerto_pwa_banner_dismissed_v1';

export const PWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
  };

  const handleInstall = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Instalar aplicação"
        className="mx-auto max-w-6xl px-4 md:px-6 pt-3"
      >
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#0B2545] truncate">
                Instalar PreçoCerto no telemóvel
              </p>
              <p className="text-[11px] text-[#475569] hidden sm:block truncate">
                Acesso rápido no ecrã principal e consulta mais leve em redes móveis.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0B2545] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#13355E] transition-colors"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {isIOS ? 'Como instalar' : 'Instalar'}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Fechar aviso de instalação"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-white/70"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07192F]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-banner-install-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E2E8F0] p-6">
            <div className="flex items-start justify-between gap-4">
              <h3
                id="ios-banner-install-title"
                className="font-display text-lg font-bold text-[#0B2545]"
              >
                Instalar no iPhone ou iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
                aria-label="Fechar instruções"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm text-[#475569] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs font-semibold text-[#1D4ED8] mt-0.5">1.</span>
                <span>
                  Toque em <Share className="inline h-4 w-4 text-[#0B2545] mx-0.5" aria-hidden="true" />{' '}
                  <strong>Partilhar</strong> no Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-xs font-semibold text-[#1D4ED8] mt-0.5">2.</span>
                <span>
                  Escolha <strong>Adicionar ao Ecrã principal</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
