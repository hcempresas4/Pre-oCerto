import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { submitReport } from '../services/reportService';
import type { ReportReasonType, ReportTargetType } from '../types/domain';

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  user: { uid: string; email: string | null; displayName: string | null } | null;
  onRequireSignIn: () => void;
  onToast: (message: string, tone?: 'success' | 'error') => void;
}

const REASONS: { value: ReportReasonType; label: string }[] = [
  { value: 'wrong_price', label: 'Preço incorreto' },
  { value: 'nonexistent_product', label: 'Produto inexistente' },
  { value: 'misleading_info', label: 'Informação enganosa' },
  { value: 'wrong_store_info', label: 'Loja com informação incorreta' },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
  user,
  onRequireSignIn,
  onToast,
}) => {
  const [reasonType, setReasonType] = useState<ReportReasonType>('wrong_price');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onToast('Inicie sessão com o Google para enviar uma denúncia.', 'error');
      onRequireSignIn();
      return;
    }
    if (description.trim().length < 5) {
      onToast('Descreva brevemente o problema encontrado (mín. 5 caracteres).', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await submitReport({
        reporterUid: user.uid,
        reporterEmail: user.email || undefined,
        reporterName: user.displayName || undefined,
        targetType,
        targetId,
        targetLabel,
        reasonType,
        description: description.trim(),
      });
      setDescription('');
      onToast('Denúncia registada. A equipa administrativa irá analisar.', 'success');
      onClose();
    } catch {
      onToast('Não foi possível enviar a denúncia. Tente novamente.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Denunciar problema"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07192F]/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-[#0B2545]">
            <Flag className="h-5 w-5 text-red-600" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold">Denunciar informação</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-[#475569]">
          A reportar: <strong className="text-[#0B2545]">{targetLabel}</strong>
        </p>

        {!user ? (
          <div className="space-y-4 pt-2">
            <p className="text-sm text-[#475569]">
              Para evitar abusos e permitir o acompanhamento da resolução, inicie sessão com a sua
              conta Google.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequireSignIn();
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF]"
            >
              Entrar com o Google
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="rep-reason" className="block text-sm font-medium text-[#0B2545]">
                Motivo da denúncia
              </label>
              <select
                id="rep-reason"
                value={reasonType}
                onChange={(e) => setReasonType(e.target.value as ReportReasonType)}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm text-[#0F172A]"
              >
                {REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rep-desc" className="block text-sm font-medium text-[#0B2545]">
                Detalhes do problema
              </label>
              <textarea
                id="rep-desc"
                rows={4}
                required
                minLength={5}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Indique o preço observado na loja, o que está incorreto ou outras notas úteis."
                className="mt-1.5 w-full rounded-xl border border-[#CBD5E1] p-3 text-sm text-[#0F172A]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {submitting ? 'A enviar...' : 'Enviar denúncia'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
