import React, { useState, useEffect } from 'react';
import { AlertTriangle, ShieldAlert, DatabaseBackup, Lock, X, CheckCircle2 } from 'lucide-react';
import { LocalDatabaseService } from '../../services/localDatabase';
import { showToast } from './ToastNotification';

export interface SecurityConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description: string;
  warningNote?: string;
  confirmKeyword?: string; // mot requis pour débloquer (ex: 'NETTOYER' ou 'REINITIALISER')
  confirmButtonText?: string;
  isDestructive?: boolean;
  createSafetyBackup?: boolean; // crée un snapshot SQLite de sécurité avant l'action
}

export const SecurityConfirmModal: React.FC<SecurityConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  warningNote,
  confirmKeyword = 'CONFIRMER',
  confirmButtonText = 'Exécuter l\'opération',
  isDestructive = true,
  createSafetyBackup = true,
}) => {
  const [inputWord, setInputWord] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusStep, setStatusStep] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setInputWord('');
      setIsProcessing(false);
      setStatusStep(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isKeywordMatching = inputWord.trim().toUpperCase() === confirmKeyword.toUpperCase();

  const handleExecute = async () => {
    if (!isKeywordMatching || isProcessing) return;

    setIsProcessing(true);
    try {
      if (createSafetyBackup) {
        setStatusStep('Création d\'un point de restauration de sécurité SQLite...');
        const backup = await LocalDatabaseService.createBackup('MANUAL', true).catch(() => null);
        if (backup) {
          showToast('Sauvegarde de secours créée', `Point de retour : ${backup.name}`, 'info');
        }
      }

      setStatusStep('Exécution de l\'opération sécurisée...');
      await onConfirm();
      onClose();
    } catch (err: any) {
      showToast('Erreur lors de l\'opération', err?.message || 'Une erreur est survenue.', 'error');
    } finally {
      setIsProcessing(false);
      setStatusStep(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs select-none animate-fade-in">
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-2xl rounded-none overflow-hidden"
        style={{ boxShadow: 'var(--shadow-2xl)' }}
      >
        {/* Header Danger */}
        <div className={`p-4 border-b flex items-center justify-between ${
          isDestructive
            ? 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-400'
            : 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-400'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-none flex items-center justify-center shrink-0 ${
              isDestructive
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-amber-600 text-white shadow-xs'
            }`}>
              <ShieldAlert className="w-4.5 h-4.5 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight uppercase">
                {title}
              </h2>
              <p className="text-[10.5px] opacity-80 font-medium">
                Zone de Sécurité & Protection Intégrale des Données
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-500/10 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corps du message */}
        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {description}
          </p>

          {warningNote && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 text-xs rounded-none flex items-start gap-2.5 leading-snug">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Avertissement : </span>
                {warningNote}
              </div>
            </div>
          )}

          {/* Garantie de Sauvegarde Préventive */}
          {createSafetyBackup && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs rounded-none flex items-start gap-2.5">
              <DatabaseBackup className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Point de restauration automatique activé</p>
                <p className="text-[11px] opacity-90 mt-0.5">
                  Une sauvegarde SQLite complète sera immédiatement enregistrée avant d'appliquer cette action pour vous permettre de restaurer l'état exact si nécessaire.
                </p>
              </div>
            </div>
          )}

          {/* Validation par mot-clé */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Pour confirmer, tapez le mot <span className="font-mono font-bold text-rose-600 dark:text-rose-400 px-1 py-0.5 bg-rose-100 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800">{confirmKeyword}</span> ci-dessous :
            </label>
            <input
              type="text"
              value={inputWord}
              onChange={(e) => setInputWord(e.target.value)}
              disabled={isProcessing}
              placeholder={`Tapez ${confirmKeyword} ici...`}
              className="w-full h-9 px-3 rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500"
            />
          </div>

          {statusStep && (
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 animate-pulse">
              <span className="w-3.5 h-3.5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              <span>{statusStep}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="px-3.5 h-8.5 rounded-none border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            Annuler
          </button>

          <button
            type="button"
            onClick={handleExecute}
            disabled={!isKeywordMatching || isProcessing}
            className={`px-4 h-8.5 rounded-none text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              isDestructive
                ? 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 shadow-xs'
                : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 shadow-xs'
            }`}
          >
            {isProcessing ? (
              <>
                <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Traitement en cours...</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>{confirmButtonText}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
