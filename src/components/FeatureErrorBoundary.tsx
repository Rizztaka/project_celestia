import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';
import type { AppError } from '../types/errors';
import { recordDiagnostic } from '../services/diagnostics';
import { normalizeError } from '../services/error-service';

export interface FeatureErrorBoundaryProps {
  children: ReactNode;
  feature: string;
  fallbackTitle?: string;
  onRetry?: () => void;
  onClose?: () => void;
  variant?: 'modal' | 'inline';
}

interface FeatureErrorBoundaryState {
  hasError: boolean;
  appError?: AppError;
}

/**
 * Isolated error boundary for modals and self-contained panels so failures never crash
 * the surrounding application workspace and never discard saved local storage.
 */
export class FeatureErrorBoundary extends Component<
  FeatureErrorBoundaryProps,
  FeatureErrorBoundaryState
> {
  public state: FeatureErrorBoundaryState = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): FeatureErrorBoundaryState {
    return {
      hasError: true,
      appError: normalizeError(error, {
        feature: 'feature-panel',
        fallbackCode: 'ERR_APP_RENDER',
      }),
    };
  }

  public componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    const appError = normalizeError(error, {
      feature: this.props.feature,
      fallbackCode: 'ERR_APP_RENDER',
    });
    recordDiagnostic(appError, 'internal');
    this.setState({ appError });
  }

  private handleRetry = () => {
    try {
      this.props.onRetry?.();
    } catch {
      // Avoid cascading retry handler throws
    }
    this.setState({ hasError: false, appError: undefined });
  };

  private handleClose = () => {
    this.setState({ hasError: false, appError: undefined });
    this.props.onClose?.();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { fallbackTitle = 'Feature Temporarily Unavailable', onClose, variant = 'inline' } =
      this.props;
    const error = this.state.appError;

    const card = (
      <div
        role="alert"
        className="bg-[#121420] border border-rose-500/45 rounded-2xl p-5 sm:p-6 text-center space-y-4 shadow-2xl max-w-md w-full mx-auto"
      >
        <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-400/35 flex items-center justify-center mx-auto text-rose-300">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-zinc-100">{fallbackTitle}</h2>
          <p className="text-xs text-zinc-300 leading-relaxed">
            {error?.userMessage ||
              'This panel encountered an unexpected error. Your saved account data was not modified.'}
          </p>
          {error?.recoveryHint && (
            <p className="text-xs text-zinc-400 leading-relaxed">{error.recoveryHint}</p>
          )}
          {error?.code && (
            <p className="text-[11px] font-mono text-zinc-400">Error Code: {error.code}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={this.handleRetry}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[#d4af37] hover:bg-[#e5c14d] text-[#0a0b0e] text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Try Again</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={this.handleClose}
              className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-[#1c2032] hover:bg-[#252b44] text-zinc-100 text-xs font-semibold border border-[#323a5a] transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Close</span>
            </button>
          )}
        </div>
      </div>
    );

    if (variant === 'modal') {
      return (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={fallbackTitle}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          {card}
        </div>
      );
    }

    return <div className="my-4">{card}</div>;
  }
}
