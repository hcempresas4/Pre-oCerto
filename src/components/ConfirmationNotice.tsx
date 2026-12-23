import React from 'react';
import { Info } from 'lucide-react';

interface ConfirmationNoticeProps {
  compact?: boolean;
}

export const ConfirmationNotice: React.FC<ConfirmationNoticeProps> = ({ compact = false }) => {
  return (
    <div
      className={`flex items-start gap-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] ${
        compact ? 'px-3.5 py-2.5 text-xs' : 'px-4 py-3.5 text-sm'
      } text-[#334155] leading-relaxed`}
      role="note"
    >
      <Info className="h-4 w-4 shrink-0 text-[#1D4ED8] mt-0.5" aria-hidden="true" />
      <p>
        <strong className="font-semibold text-[#0B2545]">Compra presencial:</strong> o PreçoCerto não
        processa pagamentos nem faz entregas. Confirme sempre o preço atual e a disponibilidade
        diretamente na loja física antes de se deslocar.
      </p>
    </div>
  );
};
