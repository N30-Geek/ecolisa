import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, ChevronDown, ChevronUp } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    showDetails: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null, showDetails: false };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] Erreur interceptée dans l\'interface :', error, errorInfo);
    this.setState({ errorInfo });
    try {
      if ((window as any).electronAPI?.logCrash) {
        (window as any).electronAPI.logCrash({
          message: error.message,
          stack: error.stack,
          componentStack: errorInfo.componentStack,
        });
      }
    } catch {
      // Ignorer
    }
  }

  private handleReload = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    } else {
      window.location.reload();
    }
  };

  private handleGoHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    try {
      window.dispatchEvent(new CustomEvent('ecolisa:navigate', { detail: 'dashboard' }));
    } catch {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[400px] w-full flex items-center justify-center p-6 animate-fade-in">
          <div
            className="w-full max-w-xl rounded-none border shadow-2xl p-6 space-y-5"
            style={{
              background: 'var(--bg-surface, #ffffff)',
              borderColor: 'var(--border, #e2e8f0)',
              color: 'var(--text-primary, #0f172a)',
            }}
          >
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-none bg-rose-500/15 text-rose-600 border border-rose-500/30 shrink-0">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black">
                  {this.props.fallbackTitle || 'Une erreur d\'affichage a été interceptée'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Le système a isolé l'erreur pour éviter la fermeture inattendue de l'application et protéger vos données.
                </p>
              </div>
            </div>

            {this.state.error && (
              <div
                className="p-3 rounded-none border text-xs font-mono space-y-2 bg-slate-500/5"
                style={{ borderColor: 'var(--border, #e2e8f0)' }}
              >
                <div className="font-bold text-rose-600 dark:text-rose-400 break-words">
                  {this.state.error.name}: {this.state.error.message}
                </div>

                <button
                  type="button"
                  onClick={() => this.setState({ showDetails: !this.state.showDetails })}
                  className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {this.state.showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{this.state.showDetails ? 'Masquer les détails techniques' : 'Afficher les détails techniques'}</span>
                </button>

                {this.state.showDetails && (
                  <pre className="text-[10px] text-slate-500 dark:text-slate-400 max-h-48 overflow-auto whitespace-pre-wrap pt-2 border-t border-slate-300 dark:border-slate-700">
                    {this.state.error.stack || 'Aucune trace disponible.'}
                    {this.state.errorInfo?.componentStack}
                  </pre>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t" style={{ borderColor: 'var(--border, #e2e8f0)' }}>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="px-4 py-2 rounded-none border text-xs font-bold flex items-center gap-2 hover:bg-slate-500/10 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border, #e2e8f0)' }}
              >
                <Home className="w-3.5 h-3.5" />
                <span>Tableau de Bord</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Réessayer / Recharger</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
