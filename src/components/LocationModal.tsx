import React, { useEffect, useState } from 'react';
import { LocateFixed, MapPin, X } from 'lucide-react';
import { ANGOLA_PROVINCES, getMunicipalitiesForProvince } from '../data/angolaLocations';
import type { LocationPreference } from '../types/domain';

interface LocationModalProps {
  open: boolean;
  onClose: () => void;
  location: LocationPreference;
  gpsStatus: 'idle' | 'loading' | 'success' | 'error';
  gpsMessage: string | null;
  onSaveManual: (province: string, municipality: string) => void;
  onClear: () => void;
  onRequestGps: () => Promise<LocationPreference | null>;
}

export const LocationModal: React.FC<LocationModalProps> = ({
  open,
  onClose,
  location,
  gpsStatus,
  gpsMessage,
  onSaveManual,
  onClear,
  onRequestGps,
}) => {
  const [selectedProvince, setSelectedProvince] = useState(location.province);
  const [selectedMunicipality, setSelectedMunicipality] = useState(location.municipality);

  useEffect(() => {
    if (open) {
      setSelectedProvince(location.province);
      setSelectedMunicipality(location.municipality);
    }
  }, [open, location.province, location.municipality]);

  if (!open) return null;

  const municipalities =
    selectedProvince !== 'all' ? getMunicipalitiesForProvince(selectedProvince) : [];

  const handleProvinceChange = (province: string) => {
    setSelectedProvince(province);
    setSelectedMunicipality('all');
  };

  const handleGps = async () => {
    const result = await onRequestGps();
    if (result) {
      setSelectedProvince(result.province);
      setSelectedMunicipality(result.municipality);
    }
  };

  const handleApply = () => {
    onSaveManual(selectedProvince, selectedMunicipality);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#07192F]/40 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] p-6 pb-8 sm:pb-6 animate-rise">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#CBD5E1] sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="location-modal-title" className="font-display text-lg font-bold text-[#0B2545]">
              Escolher localização
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Filtre lojas físicas por província e município. A partilha de GPS é opcional.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#475569] hover:bg-[#F1F5F9]"
            aria-label="Fechar janela de localização"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleGps()}
          disabled={gpsStatus === 'loading'}
          className="mt-5 flex w-full min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-2.5 text-sm font-semibold text-[#0B2545] hover:bg-[#EFF6FF] hover:border-[#93C5FD] transition-colors disabled:opacity-60"
        >
          <LocateFixed className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
          {gpsStatus === 'loading' ? 'A obter localização...' : 'Usar minha localização GPS'}
        </button>

        {gpsMessage && (
          <p
            className={`mt-2.5 text-xs leading-relaxed ${
              gpsStatus === 'error' ? 'text-amber-800' : 'text-[#047857]'
            }`}
          >
            {gpsMessage}
          </p>
        )}

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="modal-province" className="block text-sm font-medium text-[#0B2545]">
              Província
            </label>
            <div className="relative mt-1.5">
              <MapPin
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <select
                id="modal-province"
                value={selectedProvince}
                onChange={(e) => handleProvinceChange(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-[#CBD5E1] bg-white pl-10 pr-4 text-sm text-[#0F172A] focus:border-[#1D4ED8]"
              >
                <option value="all">Toda Angola</option>
                {ANGOLA_PROVINCES.map((prov) => (
                  <option key={prov.name} value={prov.name}>
                    {prov.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="modal-municipality" className="block text-sm font-medium text-[#0B2545]">
              Município
            </label>
            <select
              id="modal-municipality"
              value={selectedMunicipality}
              onChange={(e) => setSelectedMunicipality(e.target.value)}
              disabled={selectedProvince === 'all'}
              className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm text-[#0F172A] focus:border-[#1D4ED8] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
            >
              <option value="all">Todos os municípios</option>
              {municipalities.map((mun) => (
                <option key={mun} value={mun}>
                  {mun}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onClear();
              onClose();
            }}
            className="min-h-[46px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-semibold text-[#475569] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap"
          >
            Limpar
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 min-h-[46px] rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
          >
            Aplicar localização
          </button>
        </div>
      </div>
    </div>
  );
};
