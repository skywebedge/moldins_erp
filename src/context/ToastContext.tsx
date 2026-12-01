'use client';

import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import { ToastContainer, toast as rtToast, type TypeOptions } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useTheme } from './ThemeContext';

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
  removeToast: (id?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const DEFAULT_TITLES: Record<ToastType, string> = {
  success: 'Done',
  error: 'Failed',
  warning: 'Attention',
  info: 'Notice',
  nav: 'Opened',
};

const DEVANAGARI_RE = /[\u0900-\u097F]/;

function toShortEnglishAlert(raw: string, fallback: string): string {
  let text = String(raw || '')
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\uFE0F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) return '';

  // If bilingual format "Hindi text (English text)", extract concise English part
  if (DEVANAGARI_RE.test(text)) {
    const parenMatches = Array.from(text.matchAll(/\(([^()]{3,120})\)/g));
    for (let i = parenMatches.length - 1; i >= 0; i--) {
      const candidate = parenMatches[i][1].trim();
      if (!DEVANAGARI_RE.test(candidate) && /[a-zA-Z]{3,}/.test(candidate)) {
        text = candidate;
        break;
      }
    }
  }

  if (DEVANAGARI_RE.test(text)) {
    return fallback;
  }

  const lower = text.toLowerCase();
  if (lower.includes('load nahi ho paye') || lower.includes('load nahi ho paya')) {
    return 'Failed to load data.';
  }
  if (lower.includes('safaltapoorvak jod diya gaya')) return 'Added successfully.';
  if (lower.includes('update ho gaya')) return 'Updated successfully.';
  if (lower.includes('hata diya gaya')) return 'Deleted successfully.';
  if (lower.includes('nahi mila')) return 'Record not found.';
  if (lower.includes('kripya login karein')) return 'Please sign in.';

  return text;
}

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { resolvedTheme } = useTheme();
  const recentSignaturesRef = useRef<Map<string, number>>(new Map());

  const removeToast = useCallback((id?: string) => {
    rtToast.dismiss(id);
  }, []);

  const addToastInternal = useCallback(
    (
      type: ToastType,
      message: string,
      title?: string,
      duration = 3500,
      isAuto = false
    ) => {
      // Never show alerts for tab/route navigation
      if (type === 'nav') return;

      const defaultMsgFallback =
        type === 'success'
          ? 'Saved successfully.'
          : type === 'error'
          ? 'Action failed.'
          : type === 'warning'
          ? 'Please check details.'
          : 'Done.';
      const cleanMessage = toShortEnglishAlert(message, defaultMsgFallback);
      const cleanTitle = title
        ? toShortEnglishAlert(title, DEFAULT_TITLES[type])
        : undefined;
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

      const displayText = cleanMessage || cleanTitle || '';
      const showTitle =
        Boolean(cleanTitle) &&
        cleanTitle !== displayText &&
        cleanTitle !== DEFAULT_TITLES[type];

      const content = showTitle ? (
        <div className="leading-snug">
          <div className="font-semibold text-[13px]">{cleanTitle}</div>
          <div className="text-xs opacity-90 mt-0.5 break-words">{displayText}</div>
        </div>
      ) : (
        <span className="text-[13px] font-medium leading-snug break-words">{displayText}</span>
      );

      const rtType: TypeOptions =
        type === 'success' || type === 'error' || type === 'warning' || type === 'info'
          ? type
          : 'info';

      rtToast(content, {
        type: rtType,
        autoClose: duration > 0 ? duration : false,
      });
    },
    []
  );

  const toastMethods = useRef({
    success: (message: string, title?: string, duration?: number) =>
      addToastInternal('success', message, title, duration ?? 3500, false),
    error: (message: string, title?: string, duration?: number) =>
      addToastInternal('error', message, title, duration ?? 5000, false),
    warning: (message: string, title?: string, duration?: number) =>
      addToastInternal('warning', message, title, duration ?? 4000, false),
    info: (message: string, title?: string, duration?: number) =>
      addToastInternal('info', message, title, duration ?? 3200, false),
    nav: (_message: string, _title?: string, _duration?: number) => {
      // Disabled intentionally so switching tabs/pages never fires alerts
    },
  });

  toastMethods.current = {
    success: (message: string, title?: string, duration?: number) =>
      addToastInternal('success', message, title, duration ?? 3500, false),
    error: (message: string, title?: string, duration?: number) =>
      addToastInternal('error', message, title, duration ?? 5000, false),
    warning: (message: string, title?: string, duration?: number) =>
      addToastInternal('warning', message, title, duration ?? 4000, false),
    info: (message: string, title?: string, duration?: number) =>
      addToastInternal('info', message, title, duration ?? 3200, false),
    nav: (_message: string, _title?: string, _duration?: number) => {
      // Disabled intentionally so switching tabs/pages never fires alerts
    },
  };

  useEffect(() => {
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
        duration ?? (type === 'error' ? 5000 : 3500),
        true
      );
    };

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
              parsed.duration || 3500,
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

  return (
    <ToastContext.Provider value={{ toast: toastMethods.current, removeToast }}>
      {children}
      <ToastContainer
        position="top-right"
        autoClose={3500}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        rtl={false}
        pauseOnFocusLoss={false}
        draggable
        pauseOnHover
        limit={4}
        theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
        style={{ zIndex: 99999 }}
      />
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
  nav: (_message: string, _title?: string, _duration?: number) => {
    // Disabled intentionally so switching tabs/pages never fires alerts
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
  if (typeof window === 'undefined' || type === 'nav') return;
  try {
    (window as any).__lastManualToastTime = Date.now();
    sessionStorage.setItem(
      'moldins_flash_toast',
      JSON.stringify({ type, message, title, duration })
    );
  } catch {}
}

export default ToastProvider;
