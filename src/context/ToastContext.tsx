'use client';

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  X,
  Compass,
} from 'lucide-react';
import { useLanguage } from './LanguageContext';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'nav';

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration: number;
  timestamp: string;
  closing?: boolean;
}

interface ToastContextType {
  toast: {
    success: (message: string, title?: string, duration?: number) => void;
    error: (message: string, title?: string, duration?: number) => void;
    warning: (message: string, title?: string, duration?: number) => void;
    info: (message: string, title?: string, duration?: number) => void;
    nav: (message: string, title?: string, duration?: number) => void;
  };
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

interface ToastCardProps {
  item: ToastItem;
  lang: 'en' | 'hi';
  onDismiss: (id: string) => void;
}

const TOAST_STYLES: Record<
  ToastType,
  {
    icon: React.ReactNode;
    iconBg: string;
    border: string;
    accent: string;
    shadow: string;
    tagEn: string;
    tagHi: string;
    defaultTitleEn: string;
    defaultTitleHi: string;
    tagClass: string;
  }
> = {
  success: {
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
    iconBg: 'bg-emerald-500/15 ring-1 ring-emerald-500/25',
    border: 'border-emerald-500/35 dark:border-emerald-500/40',
    accent: 'bg-gradient-to-b from-emerald-400 to-emerald-600',
    shadow: 'shadow-[0_16px_40px_-10px_rgba(16,185,129,0.28)]',
    tagEn: 'Success',
    tagHi: 'सफल',
    defaultTitleEn: 'Completed Successfully',
    defaultTitleHi: 'कार्य सफल रहा',
    tagClass:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  },
  error: {
    icon: <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
    iconBg: 'bg-rose-500/15 ring-1 ring-rose-500/25',
    border: 'border-rose-500/40 dark:border-rose-500/45',
    accent: 'bg-gradient-to-b from-rose-400 to-rose-600',
    shadow: 'shadow-[0_16px_40px_-10px_rgba(244,63,94,0.3)]',
    tagEn: 'Error',
    tagHi: 'त्रुटि',
    defaultTitleEn: 'Action Failed',
    defaultTitleHi: 'त्रुटि हुई',
    tagClass: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
  },
  warning: {
    icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
    iconBg: 'bg-amber-500/15 ring-1 ring-amber-500/25',
    border: 'border-amber-500/35 dark:border-amber-500/40',
    accent: 'bg-gradient-to-b from-amber-400 to-amber-600',
    shadow: 'shadow-[0_16px_40px_-10px_rgba(245,158,11,0.26)]',
    tagEn: 'Warning',
    tagHi: 'चेतावनी',
    defaultTitleEn: 'Attention Required',
    defaultTitleHi: 'कृपया ध्यान दें',
    tagClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  info: {
    icon: <Info className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
    iconBg: 'bg-blue-500/15 ring-1 ring-blue-500/25',
    border: 'border-blue-500/35 dark:border-blue-500/40',
    accent: 'bg-gradient-to-b from-blue-400 to-blue-600',
    shadow: 'shadow-[0_16px_40px_-10px_rgba(59,130,246,0.24)]',
    tagEn: 'Info',
    tagHi: 'सूचना',
    defaultTitleEn: 'System Notice',
    defaultTitleHi: 'सिस्टम सूचना',
    tagClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
  },
  nav: {
    icon: <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
    iconBg: 'bg-indigo-500/15 ring-1 ring-indigo-500/25',
    border: 'border-indigo-500/35 dark:border-indigo-500/40',
    accent: 'bg-gradient-to-b from-indigo-400 to-indigo-600',
    shadow: 'shadow-[0_16px_40px_-10px_rgba(99,102,241,0.24)]',
    tagEn: 'Opened',
    tagHi: 'खोला गया',
    defaultTitleEn: 'Screen Switched',
    defaultTitleHi: 'स्क्रीन खोली गई',
    tagClass:
      'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
  },
};

function ToastCard({ item, lang, onDismiss }: ToastCardProps) {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef<number>(item.duration);
  const lastTickRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!item.duration || item.duration <= 0 || item.closing) return;
    if (paused) {
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - lastTickRef.current)
      );
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    lastTickRef.current = Date.now();
    timerRef.current = setTimeout(() => {
      onDismiss(item.id);
    }, remainingRef.current);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [paused, item.id, item.duration, item.closing, onDismiss]);

  const cfg = TOAST_STYLES[item.type];
  const resolvedTitle =
    item.title || (lang === 'hi' ? cfg.defaultTitleHi : cfg.defaultTitleEn);

  return (
    <div
      role="alert"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`pointer-events-auto relative overflow-hidden rounded-2xl border ${cfg.border} bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl ${cfg.shadow} transition-all duration-200 ${
        item.closing
          ? 'opacity-0 translate-x-6 scale-95'
          : 'opacity-100 translate-x-0 scale-100'
      }`}
      style={{
        animation: item.closing
          ? undefined
          : 'toastSlideInRight 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      }}
    >
      {/* Left Gradient Accent Bar */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${cfg.accent}`} />

      <div className="p-3.5 pl-4 flex items-start gap-3">
        {/* Soft Tinted Icon Pill */}
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${cfg.iconBg}`}
        >
          {cfg.icon}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span
              className={`inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${cfg.tagClass}`}
            >
              {lang === 'hi' ? cfg.tagHi : cfg.tagEn}
            </span>
            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
              {item.timestamp}
            </span>
          </div>

          <h4 className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug">
            {resolvedTitle}
          </h4>

          {item.message && item.message !== resolvedTitle && (
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5 break-words">
              {item.message}
            </p>
          )}
        </div>

        {/* Dismiss Button */}
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Dismiss alert"
          className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Smooth Progress Bar */}
      {item.duration > 0 && (
        <div className="w-full bg-slate-100 dark:bg-slate-800/80 h-[3px] overflow-hidden">
          <div
            className={`h-full ${cfg.accent} origin-left`}
            style={{
              animation: `toastShrinkBar ${item.duration}ms linear forwards`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang } = useLanguage();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const recentSignaturesRef = useRef<Map<string, number>>(new Map());

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, closing: true } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 180);
  }, []);

  const addToastInternal = useCallback(
    (
      type: ToastType,
      message: string,
      title?: string,
      duration = 4000,
      isAuto = false
    ) => {
      const cleanMessage = String(message || '').trim();
      const cleanTitle = title ? String(title).trim() : undefined;
      if (!cleanMessage && !cleanTitle) return;

      const now = Date.now();
      if (!isAuto && typeof window !== 'undefined') {
        (window as any).__lastManualToastTime = now;
      }

      // Deduplicate identical alerts within 1.5s window
      const sig = `${type}:${cleanTitle || ''}:${cleanMessage}`;
      const lastSigAt = recentSignaturesRef.current.get(sig) || 0;
      if (now - lastSigAt < 1500) {
        return;
      }
      recentSignaturesRef.current.set(sig, now);
      if (recentSignaturesRef.current.size > 30) {
        const cutoff = now - 5000;
        recentSignaturesRef.current.forEach((ts, key) => {
          if (ts < cutoff) recentSignaturesRef.current.delete(key);
        });
      }

      const id = `${now}-${Math.random().toString(36).substring(2, 7)}`;
      const timestamp = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const newToast: ToastItem = {
        id,
        type,
        message: cleanMessage || cleanTitle || '',
        title: cleanMessage ? cleanTitle : undefined,
        duration,
        timestamp,
      };

      setToasts((prev) => [...prev.slice(-3), newToast]);
    },
    []
  );

  const toastMethods = useRef({
    success: (message: string, title?: string, duration?: number) =>
      addToastInternal('success', message, title, duration ?? 4000, false),
    error: (message: string, title?: string, duration?: number) =>
      addToastInternal('error', message, title, duration ?? 5500, false),
    warning: (message: string, title?: string, duration?: number) =>
      addToastInternal('warning', message, title, duration ?? 4500, false),
    info: (message: string, title?: string, duration?: number) =>
      addToastInternal('info', message, title, duration ?? 3500, false),
    nav: (message: string, title?: string, duration?: number) =>
      addToastInternal('nav', message, title, duration ?? 2400, false),
  });

  // Keep toastMethods updated when addToastInternal updates
  toastMethods.current = {
    success: (message: string, title?: string, duration?: number) =>
      addToastInternal('success', message, title, duration ?? 4000, false),
    error: (message: string, title?: string, duration?: number) =>
      addToastInternal('error', message, title, duration ?? 5500, false),
    warning: (message: string, title?: string, duration?: number) =>
      addToastInternal('warning', message, title, duration ?? 4500, false),
    info: (message: string, title?: string, duration?: number) =>
      addToastInternal('info', message, title, duration ?? 3500, false),
    nav: (message: string, title?: string, duration?: number) =>
      addToastInternal('nav', message, title, duration ?? 2400, false),
  };

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;

    (window as any).__toast = toastMethods.current;
    (window as any).__toastAuto = (
      type: ToastType,
      message: string,
      title?: string,
      duration?: number
    ) => {
      addToastInternal(
        type,
        message,
        title,
        duration ?? (type === 'error' ? 5500 : 3800),
        true
      );
    };

    // Route any legacy window.alert(...) to the premium top-right toast UI
    const nativeAlert = window.alert.bind(window);
    window.alert = (msg?: any) => {
      const text = String(msg ?? '').trim();
      if (!text) return;
      const lower = text.toLowerCase();
      if (
        lower.includes('error') ||
        lower.includes('fail') ||
        lower.includes('unable') ||
        lower.includes('please enter') ||
        lower.includes('required') ||
        lower.includes('invalid') ||
        text.includes('त्रुटि') ||
        text.includes('विफल') ||
        text.includes('कृपया')
      ) {
        toastMethods.current.error(text);
      } else if (
        lower.includes('success') ||
        lower.includes('saved') ||
        lower.includes('deleted') ||
        text.includes('सफल')
      ) {
        toastMethods.current.success(text);
      } else {
        toastMethods.current.warning(text);
      }
    };

    // Consume pending flash toast across full page redirects
    try {
      const flash = sessionStorage.getItem('moldins_flash_toast');
      if (flash) {
        sessionStorage.removeItem('moldins_flash_toast');
        const parsed = JSON.parse(flash);
        if (parsed && parsed.type && parsed.message) {
          setTimeout(() => {
            addToastInternal(
              parsed.type,
              parsed.message,
              parsed.title,
              parsed.duration || 4000,
              false
            );
          }, 120);
        }
      }
    } catch {}

    return () => {
      window.alert = nativeAlert;
    };
  }, [addToastInternal]);

  const toastPortal =
    mounted && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              aria-live="assertive"
              className="fixed top-4 right-4 sm:top-5 sm:right-5 z-[9999] w-[calc(100vw-32px)] sm:w-[390px] max-w-[390px] flex flex-col gap-2.5 pointer-events-none"
              style={{ zIndex: 9999 }}
            >
              {toasts.map((item) => (
                <ToastCard
                  key={item.id}
                  item={item}
                  lang={lang}
                  onDismiss={removeToast}
                />
              ))}
            </div>
            <style jsx global>{`
              @keyframes toastSlideInRight {
                from {
                  opacity: 0;
                  transform: translate3d(28px, -8px, 0) scale(0.96);
                }
                to {
                  opacity: 1;
                  transform: translate3d(0, 0, 0) scale(1);
                }
              }
              @keyframes toastShrinkBar {
                from {
                  transform: scaleX(1);
                }
                to {
                  transform: scaleX(0);
                }
              }
            `}</style>
          </>,
          document.body
        )
      : null;

  return (
    <ToastContext.Provider value={{ toast: toastMethods.current, removeToast }}>
      {children}
      {toastPortal}
    </ToastContext.Provider>
  );
};

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context.toast;
}

export const toast = {
  success: (message: string, title?: string, duration?: number) => {
    if (typeof window !== 'undefined') (window as any).__toast?.success(message, title, duration);
  },
  error: (message: string, title?: string, duration?: number) => {
    if (typeof window !== 'undefined') (window as any).__toast?.error(message, title, duration);
  },
  warning: (message: string, title?: string, duration?: number) => {
    if (typeof window !== 'undefined') (window as any).__toast?.warning(message, title, duration);
  },
  info: (message: string, title?: string, duration?: number) => {
    if (typeof window !== 'undefined') (window as any).__toast?.info(message, title, duration);
  },
  nav: (message: string, title?: string, duration?: number) => {
    if (typeof window !== 'undefined') (window as any).__toast?.nav(message, title, duration);
  },
};

if (typeof window !== 'undefined') {
  (window as any).toast = toast;
}

declare global {
  var toast: {
    success: (message: string, title?: string, duration?: number) => void;
    error: (message: string, title?: string, duration?: number) => void;
    warning: (message: string, title?: string, duration?: number) => void;
    info: (message: string, title?: string, duration?: number) => void;
    nav: (message: string, title?: string, duration?: number) => void;
  };
}

/**
 * Save a toast into sessionStorage to be displayed immediately after a full page redirect/reload
 */
export function setFlashToast(
  type: ToastType,
  message: string,
  title?: string,
  duration?: number
) {
  if (typeof window === 'undefined') return;
  try {
    (window as any).__lastManualToastTime = Date.now();
    sessionStorage.setItem(
      'moldins_flash_toast',
      JSON.stringify({ type, message, title, duration })
    );
  } catch {}
}

export default ToastProvider;
