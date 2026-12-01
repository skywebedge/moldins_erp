'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserRole, RolePermissions, ROLE_PERMISSIONS } from '../config/permissions';
import { api } from '@/lib/api';

export interface AuthUser {
  id: string;
  phone: string;
  name: string;
  email: string | null;
  role: UserRole;
  assignedSiteIds: string[];
  permissions: RolePermissions;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<{ success: boolean; message?: string; user?: AuthUser }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== 'undefined' &&
  (window.location.hostname.includes('guptajiconstruction.com') ||
    (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'))
    ? 'http://localhost:5000'
    : '');

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchCurrentUser = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      // Fetch current authenticated user via safe central API helper
      let data: any = null;
      try {
        data = await api.get('/api/auth/me', { timeoutMs: 8000, retries: 1 });
      } catch (err: any) {
        if (err.status === 401 || err.status === 403) {
          setUser(null);
          if (typeof window !== 'undefined') {
            localStorage.removeItem('moldins_user');
            localStorage.removeItem('moldins_token');
          }
        }
        return;
      }

      if (data && data.success && data.user) {
        setUser(data.user);
        if (typeof window !== 'undefined') {
          localStorage.setItem('moldins_user', JSON.stringify(data.user));
        }
        return;
      }
    } catch (err) {
      // Network glitch should NOT kick user out if they have valid local session
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // 1. Instant synchronous session restore from localStorage on client mount
    if (typeof window !== 'undefined') {
      try {
        const token = localStorage.getItem('moldins_token');
        const saved = localStorage.getItem('moldins_user');
        if (token && saved) {
          setUser(JSON.parse(saved));
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    // 2. Silent background session verification
    fetchCurrentUser();
  }, []);

  const login = async (identifier: string, password: string) => {
    const cleanEmail = identifier.trim();
    const cleanPassword = password.trim();

    // Enforce email-only login: reject phone numbers immediately
    if (/^[0-9+\-\s()]{7,15}$/.test(cleanEmail)) {
      return {
        success: false,
        message: 'फोन नंबर से लॉगिन बंद है। कृपया व्यवस्थापक (Owner) द्वारा प्रदान किया गया पंजीकृत ईमेल दर्ज करें।',
      };
    }

    const payload = {
      identifier: cleanEmail,
      email: cleanEmail,
      password: cleanPassword,
    };

    try {
      const data = await api.post('/api/auth/login', payload, {
        timeoutMs: 10000,
        retries: 1,
      });

      if (data && data.success) {
        if (data.token && typeof window !== 'undefined') {
          localStorage.setItem('moldins_token', data.token);
          localStorage.setItem('token', data.token);
          if (data.user) {
            localStorage.setItem('moldins_user', JSON.stringify(data.user));
          }
          try {
            document.cookie = `auth_token=${data.token}; path=/; max-age=2592000; SameSite=Lax`;
          } catch {}
        }
        setUser(data.user);
        return { success: true, message: data.message, user: data.user };
      } else {
        return {
          success: false,
          message: data?.message || 'ईमेल पता या पासवर्ड गलत है (Invalid email or password)',
        };
      }
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'सर्वर से संपर्क नहीं हो सका। कृपया दोबारा प्रयास करें (Server connection error)',
      };
    }
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout', {}, { timeoutMs: 5000, retries: 0 });
    } catch {
      // Ignore network errors on logout to allow offline cleanup
    } finally {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('moldins_just_logged_out', '1');
        localStorage.removeItem('moldins_token');
        localStorage.removeItem('moldins_user');
        localStorage.removeItem('token');
        try {
          document.cookie = 'auth_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
        } catch {}
        setUser(null);
        window.location.href = '/login';
      } else {
        setUser(null);
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        refreshUser: fetchCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
