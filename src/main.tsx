import React from 'react';
import { createRoot } from 'react-dom/client';
import { initAppUpdateMonitor } from './services/appUpdateService';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Application recovered boundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-[100dvh] bg-[#F5F7FA] dark:bg-[#090E17] flex items-center justify-center p-6 text-center font-sans"
        >
          <div className="max-w-sm w-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
            <img src="/icon.svg?v=5" alt="ميزانيتي" className="w-16 h-16 mx-auto rounded-2xl shadow-sm" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              حدث خطأ غير متوقع في العرض
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              بياناتك محفوظة بأمان. اضغط على الزر لإعادة تشغيل الواجهة بسلاسة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#059669] hover:brightness-105 text-white font-extrabold text-sm cursor-pointer transition-all"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Prevent benign Vite HMR WebSocket connection errors from bubbling up in cloud preview
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    if (
      event.message &&
      (event.message.includes('WebSocket') || event.message.includes('ws://') || event.message.includes('wss://'))
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (
      event.reason &&
      typeof event.reason.message === 'string' &&
      (event.reason.message.includes('WebSocket') || event.reason.message.includes('ws://') || event.reason.message.includes('wss://'))
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  // Initialize centralized PWA + Version Manifest auto-update monitor
  initAppUpdateMonitor();
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
