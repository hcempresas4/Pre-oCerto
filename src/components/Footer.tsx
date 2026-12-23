import React from 'react';
import type { AppRoute } from '../types/domain';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="border-t border-[#E2E8F0] bg-white">
      <div className="mx-auto max-w-6xl px-4 md:px-6 py-10">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-8">
          <div className="max-w-sm">
            <BrandLogo />
            <p className="mt-3 text-sm font-semibold text-[#0B2545]">
              Encontre o preço certo no lugar certo.
            </p>
            <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
              Compare preços em Kwanzas e descubra onde comprar mais barato em lojas físicas
              verificadas e mercados de Angola.
            </p>
            <p className="mt-2 text-xs text-[#64748B]">
              Sem processamento de pagamentos · Sem checkout · Sem entregas
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
            <div>
              <h3 className="font-display font-semibold text-[#0B2545]">Explorar</h3>
              <ul className="mt-3 space-y-2 text-[#475569]">
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'search' })} className="hover:text-[#0B2545]">
                    Pesquisar preços
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'promotions' })} className="hover:text-[#047857] font-medium text-[#047857]">
                    Promoções ativas
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'markets' })} className="hover:text-[#0B2545]">
                    Mercados Específicos
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'categories' })} className="hover:text-[#0B2545]">
                    Categorias (24)
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'compare' })} className="hover:text-[#0B2545]">
                    Comparar equivalentes
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display font-semibold text-[#0B2545]">Área pessoal</h3>
              <ul className="mt-3 space-y-2 text-[#475569]">
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'favorites' })} className="hover:text-[#0B2545]">
                    Favoritos
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'shopping_lists' })} className="hover:text-[#0B2545]">
                    Quanto posso poupar?
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'history' })} className="hover:text-[#0B2545]">
                    Histórico
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'notifications' })} className="hover:text-[#0B2545]">
                    Notificações
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display font-semibold text-[#0B2545]">Transparência</h3>
              <ul className="mt-3 space-y-2 text-[#475569]">
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'store_apply' })} className="hover:text-[#0B2545]">
                    Candidatar loja física
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate({ view: 'profile' })} className="hover:text-[#0B2545]">
                    Tipos de conta
                  </button>
                </li>
                <li className="text-xs text-[#64748B] leading-relaxed">
                  Confirme sempre o preço e o stock na loja física.
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#64748B]">
          <span>© {new Date().getFullYear()} PreçoCerto · Mercado Angolano (Kz)</span>
          <span>Encontre o preço certo no lugar certo.</span>
        </div>
      </div>
    </footer>
  );
};
