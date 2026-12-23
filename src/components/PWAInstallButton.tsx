import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'inline' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'inline' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'card' ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0B2545]">
              Instalar PreçoCerto no telemóvel
            </h3>
            <p className="mt-1 text-sm text-[#475569]">
              Aceda rapidamente à comparação de preços diretamente a partir do ecrã principal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleClick()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B2545] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#13355E] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {isIOS ? 'Como instalar' : 'Instalar aplicação'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#0B2545] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
          Instalar app
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07192F]/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E2E8F0] p-6 animate-rise">
            <div className="flex items-start justify-between gap-4">
              <h3 id="ios-install-title" className="font-display text-lg font-bold text-[#0B2545]">
                Instalar no iPhone ou iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9]"
                aria-label="Fechar instruções"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm text-[#475569] leading-relaxed">
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[#1D4ED8] mt-0.5">1.</span>
                <span>
                  Toque no botão <Share className="inline h-4 w-4 text-[#0B2545] mx-0.5" aria-hidden="true" />{' '}
                  <strong>Partilhar</strong> na barra do Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-[#1D4ED8] mt-0.5">2.</span>
                <span>
                  Deslize e escolha <strong>Adicionar ao Ecrã principal</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
};
