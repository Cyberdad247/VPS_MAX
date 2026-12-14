import React, { useEffect, type ErrorInfo, type ReactNode } from 'react';
import { SovereignDualSyncControlCenter } from './components/dualsync/SovereignDualSyncControlCenter';
import { FirebaseAuthProvider } from './runtime/FirebaseAuthContext';
import { webMcpManager } from './runtime/WebMcpRegistry';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class SovereignErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare props: Readonly<ErrorBoundaryProps>;
  declare state: Readonly<ErrorBoundaryState>;
  declare setState: (next: Partial<ErrorBoundaryState>) => void;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(readable) as { error?: string; operationType?: string; path?: string };
      if (parsed?.error) {
        readable = `Firestore ${parsed.operationType || 'operation'} failed${
          parsed.path ? ` (${parsed.path})` : ''
        }: ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SovereignErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#01070a] text-[#b8e9f3] flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-rose-500/40 bg-[#051016] p-6 space-y-4">
            <h1 className="font-heraldic text-lg font-semibold text-amber-200">
              Camelot-OS World Tree · Recovery Shield
            </h1>
            <p className="text-xs font-mono text-rose-200 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 min-h-[40px] bg-emerald-500 hover:bg-emerald-400 text-[#01070a] text-xs font-mono font-semibold cursor-pointer"
            >
              Restore Control Center
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  useEffect(() => {
    webMcpManager.init();
  }, []);

  return (
    <SovereignErrorBoundary>
      <FirebaseAuthProvider>
        <SovereignDualSyncControlCenter />
      </FirebaseAuthProvider>
    </SovereignErrorBoundary>
  );
}
