import React from 'react';
import { ArrowLeft, Clock, Search, Trash2 } from 'lucide-react';
import { getCategoryById } from '../data/categories';
import { formatUpdatedAt } from '../lib/formatters';
import type { AppRoute, SearchHistoryEntry } from '../types/domain';

interface HistoryPageProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  entries: SearchHistoryEntry[];
  loading: boolean;
  onDeleteEntry: (entryId: string) => void;
  onReplaySearch: (entry: SearchHistoryEntry) => void;
  onNavigate: (route: AppRoute) => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  isSignedIn,
  onSignIn,
  entries,
  loading,
  onDeleteEntry,
  onReplaySearch,
  onNavigate,
}) => {
  return (
    <div className="mx-auto max-w-4xl px-4 md:px-6 py-6 md:py-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate({ view: 'profile' })}
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0B2545]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar ao perfil
      </button>

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B2545]">
          Histórico de pesquisas
        </h1>
        <p className="mt-1.5 text-sm text-[#475569]">
          Consulte ou repita pesquisas guardadas na sua conta PreçoCerto.
        </p>
      </div>

      {!isSignedIn ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <p className="text-sm text-[#475569]">
            Inicie sessão com o Google para aceder ao histórico sincronizado de pesquisas.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-5 min-h-[44px] rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            Entrar com o Google
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-xl border border-[#E2E8F0] bg-white animate-pulse" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <Clock className="mx-auto h-7 w-7 text-[#94A3B8]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-base font-semibold text-[#0B2545]">
            Sem pesquisas registadas
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            As suas pesquisas aparecerão automaticamente aqui para acesso rápido.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'search' })}
            className="mt-5 min-h-[44px] rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
          >
            Começar a pesquisar
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
          {entries.map((entry) => {
            const cat = getCategoryById(entry.categoryId);
            return (
              <div
                key={entry.id}
                className="flex items-center gap-3 p-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <Search className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onReplaySearch(entry)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="font-medium text-sm text-[#0B2545] hover:text-[#1D4ED8] truncate">
                    {entry.term}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">
                    {cat ? `${cat.shortName} · ` : ''}
                    {entry.province ? `${entry.province} · ` : ''}
                    {formatUpdatedAt(entry.createdAt)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label={`Apagar pesquisa ${entry.term}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
