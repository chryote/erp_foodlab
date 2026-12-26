import React from 'react';
import { reportClientError } from '@/lib/errorReporter';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Terjadi kesalahan pada tampilan aplikasi.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    reportClientError(error, {
      kind: 'react_error_boundary',
      componentStack: errorInfo.componentStack,
    });
  }

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-slate-900">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">
            Terjadi Kesalahan Aplikasi
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Aplikasi mengalami gangguan tak terduga dan laporan teknis telah
            dikirimkan secara otomatis.
          </p>
          {this.state.errorMessage ? (
            <pre className="mt-3 max-h-28 overflow-auto rounded-md bg-slate-100 p-2.5 text-xs text-slate-700">
              {this.state.errorMessage}
            </pre>
          ) : null}
          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Muat Ulang Halaman
            </button>
            <button
              type="button"
              onClick={this.handleReset}
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
