import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ocorreu um erro inesperado.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Erro capturado pelo ErrorBoundary:', error);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      let friendly = 'Não foi possível carregar esta secção. Tente recarregar a aplicação.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed.error && parsed.error.toLowerCase().includes('quota')) {
          friendly = 'O limite diário gratuito da base de dados foi atingido. Tente novamente amanhã.';
        } else if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
          friendly = 'Sem permissão para aceder a este conteúdo. Verifique a sua sessão.';
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-lg font-bold text-[#0B2545]">Algo não correu como esperado</h1>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Recarregar PreçoCerto
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
