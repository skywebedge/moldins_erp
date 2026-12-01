'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface FirmDetails {
  name: string;
  address: string;
  gstin: string;
  phone?: string;
  email?: string;
}

export const DEFAULT_FIRM_DETAILS: FirmDetails = {
  name: 'Gupta Ji Construction',
  address: 'E-499 A, JPIA, Amanpura, Kota',
  gstin: '08BJPPG6453G1ZX',
  phone: '',
  email: '',
};

interface FirmContextType {
  firm: FirmDetails;
  updateFirm: (details: Partial<FirmDetails>) => Promise<boolean>;
  loading: boolean;
}

const FirmContext = createContext<FirmContextType>({
  firm: DEFAULT_FIRM_DETAILS,
  updateFirm: async () => false,
  loading: false,
});

export const FirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firm, setFirm] = useState<FirmDetails>(DEFAULT_FIRM_DETAILS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const cached = localStorage.getItem('moldins_firm_details');
      if (cached) {
        setFirm(JSON.parse(cached));
      }
    } catch {}

    const fetchFirm = async () => {
      try {
        const res = await fetch('/api/settings/firm');
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.data) {
            setFirm(json.data);
            localStorage.setItem('moldins_firm_details', JSON.stringify(json.data));
          }
        }
      } catch (err) {
        console.warn('Failed to load firm details:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchFirm();
  }, []);

  const updateFirm = useCallback(async (details: Partial<FirmDetails>): Promise<boolean> => {
    const updated = { ...firm, ...details };
    setFirm(updated);
    localStorage.setItem('moldins_firm_details', JSON.stringify(updated));

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/settings/firm', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(updated),
      });

      return res.ok;
    } catch (err) {
      console.error('Failed to update firm details on server:', err);
      return false;
    }
  }, [firm]);

  return (
    <FirmContext.Provider value={{ firm, updateFirm, loading }}>
      {children}
    </FirmContext.Provider>
  );
};

export const useFirm = () => useContext(FirmContext);
