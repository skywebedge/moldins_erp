'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

interface CustomLabelsContextType {
  customLabels: Record<string, string>;
  getLabel: (defaultText: string) => string;
  updateLabel: (key: string, customText: string) => void;
  saveLabels: (newLabels: Record<string, string>) => Promise<boolean>;
  resetLabels: () => Promise<void>;
  loading: boolean;
}

const CustomLabelsContext = createContext<CustomLabelsContextType>({
  customLabels: {},
  getLabel: (text) => text,
  updateLabel: () => {},
  saveLabels: async () => false,
  resetLabels: async () => {},
  loading: false,
});

export const CustomLabelsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [customLabels, setCustomLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  // Load from localStorage first, then sync with API
  useEffect(() => {
    try {
      const cached = localStorage.getItem('moldins_custom_labels');
      if (cached) {
        setCustomLabels(JSON.parse(cached));
      }
    } catch {}

    const fetchLabels = async () => {
      try {
        const res = await fetch('/api/settings/labels');
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.data) {
            setCustomLabels(json.data);
            localStorage.setItem('moldins_custom_labels', JSON.stringify(json.data));
          }
        }
      } catch (err) {
        console.warn('Failed to fetch custom labels from API:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchLabels();
  }, []);

  const getLabel = useCallback(
    (defaultText: string): string => {
      if (!defaultText) return '';
      const trimmed = defaultText.trim();
      return customLabels[trimmed] || defaultText;
    },
    [customLabels]
  );

  const updateLabel = useCallback((key: string, customText: string) => {
    setCustomLabels((prev) => ({
      ...prev,
      [key]: customText,
    }));
  }, []);

  const saveLabels = useCallback(async (newLabels: Record<string, string>): Promise<boolean> => {
    try {
      setCustomLabels(newLabels);
      localStorage.setItem('moldins_custom_labels', JSON.stringify(newLabels));

      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/settings/labels', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify(newLabels),
      });

      return res.ok;
    } catch (err) {
      console.error('Failed to save labels to server:', err);
      return false;
    }
  }, []);

  const resetLabels = useCallback(async () => {
    setCustomLabels({});
    localStorage.removeItem('moldins_custom_labels');
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      await fetch('/api/settings/labels', {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: JSON.stringify({}),
      });
    } catch {}
  }, []);

  return (
    <CustomLabelsContext.Provider
      value={{
        customLabels,
        getLabel,
        updateLabel,
        saveLabels,
        resetLabels,
        loading,
      }}
    >
      {children}
    </CustomLabelsContext.Provider>
  );
};

export const useCustomLabels = () => useContext(CustomLabelsContext);
