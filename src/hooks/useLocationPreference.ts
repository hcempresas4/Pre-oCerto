import { useCallback, useEffect, useState } from 'react';
import { findNearestProvince } from '../data/angolaLocations';
import type { LocationPreference } from '../types/domain';

const PREF_KEY = 'precocerto_location_pref_v1';

const DEFAULT_PREF: LocationPreference = {
  province: 'all',
  municipality: 'all',
  source: 'none',
};

export function useLocationPreference(initialProvince?: string, initialMunicipality?: string) {
  const [location, setLocation] = useState<LocationPreference>(() => {
    try {
      const saved = window.localStorage.getItem(PREF_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as LocationPreference;
        if (parsed && typeof parsed.province === 'string') {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return DEFAULT_PREF;
  });

  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  useEffect(() => {
    if (
      location.source === 'none' &&
      initialProvince &&
      initialProvince !== 'all'
    ) {
      setLocation({
        province: initialProvince,
        municipality: initialMunicipality || 'all',
        source: 'manual',
      });
    }
  }, [initialProvince, initialMunicipality, location.source]);

  const savePreference = useCallback((next: LocationPreference) => {
    setLocation(next);
    try {
      window.localStorage.setItem(PREF_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setManualLocation = useCallback(
    (province: string, municipality: string) => {
      setGpsStatus('idle');
      setGpsMessage(null);
      savePreference({
        province,
        municipality: province === 'all' ? 'all' : municipality,
        source: province === 'all' ? 'none' : 'manual',
      });
    },
    [savePreference]
  );

  const clearLocation = useCallback(() => {
    setGpsStatus('idle');
    setGpsMessage(null);
    savePreference(DEFAULT_PREF);
  }, [savePreference]);

  const requestGpsLocation = useCallback((): Promise<LocationPreference | null> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('O seu dispositivo não suporta localização GPS. Escolha a província manualmente.');
      return Promise.resolve(null);
    }

    setGpsStatus('loading');
    setGpsMessage('A aguardar autorização de localização...');

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          const nearest = findNearestProvince(latitude, longitude);
          const next: LocationPreference = {
            province: nearest.name,
            municipality: 'all',
            source: 'gps',
            latitude,
            longitude,
          };
          savePreference(next);
          setGpsStatus('success');
          setGpsMessage(`Localização aproximada definida para ${nearest.name}. Pode ajustar o município.`);
          resolve(next);
        },
        (err) => {
          setGpsStatus('error');
          if (err.code === err.PERMISSION_DENIED) {
            setGpsMessage('Autorização negada. Pode selecionar a província e o município manualmente.');
          } else {
            setGpsMessage('Não foi possível obter a localização GPS. Escolha a província manualmente.');
          }
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
      );
    });
  }, [savePreference]);

  const displayLabel =
    location.province === 'all'
      ? 'Toda Angola'
      : location.municipality !== 'all'
        ? `${location.municipality}, ${location.province}`
        : location.province;

  return {
    location,
    displayLabel,
    gpsStatus,
    gpsMessage,
    setManualLocation,
    clearLocation,
    requestGpsLocation,
  };
}
