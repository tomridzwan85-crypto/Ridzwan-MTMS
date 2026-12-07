import React, { createContext, useCallback, useState } from 'react';
import type { ToastItem, ToastType } from '../types';

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (type: ToastType, title: string, message?: string) => void;
  dismissToast: (id: string) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (type: ToastType, title: string, message?: string) => {
      // Only show actionable error and safety warning popups; routine success/info feedback happens inline
      if (type === 'success' || type === 'info') {
        return;
      }
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => {
        const duplicate = prev.some(
          (t) => t.type === type && t.title === title && t.message === message,
        );
        if (duplicate) return prev;
        return [...prev.slice(-2), { id, type, title, message }];
      });
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
};
