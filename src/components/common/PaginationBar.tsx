import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import { buildPageSizeOptions } from '../../hooks/usePagination';

export interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, currentPage * pageSize);

  const pageSizeOptions = buildPageSizeOptions(pageSize, [25, 50, 100, 200]).map((s) => ({
    value: String(s),
    label: `${s} / page`,
  }));

  // Generate page numbers with ellipsis
  const pageNumbers: (number | string)[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (currentPage > 3) pageNumbers.push('...');
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let i = start; i <= end; i++) pageNumbers.push(i);
    if (currentPage < totalPages - 2) pageNumbers.push('...');
    pageNumbers.push(totalPages);
  }

  return (
    <div
      className="px-3 py-2 border-t flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs select-none"
      style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
    >
      <div className="flex items-center gap-2">
        <span className="font-normal" style={{ color: 'var(--text-muted)' }}>Afficher :</span>
        <CustomSelect
          options={pageSizeOptions}
          value={String(pageSize)}
          onChange={(val) => {
            onPageSizeChange(Number(val));
            onPageChange(1);
          }}
          className="w-28"
        />
        <span className="font-medium text-slate-500 dark:text-slate-400">
          {startItem}–{endItem} sur {totalItems}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="w-7 h-7 flex items-center justify-center rounded-none border transition-colors disabled:opacity-30 disabled:cursor-not-allowed hover:bg-indigo-500/15 cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        {pageNumbers.map((pn, idx) =>
          typeof pn === 'number' ? (
            <button
              key={`page-${pn}`}
              onClick={() => onPageChange(pn)}
              className={`min-w-[28px] h-7 px-1.5 rounded-none text-[11px] font-semibold transition-colors cursor-pointer ${
                pn === currentPage
                  ? 'bg-indigo-600 text-white border border-indigo-700 shadow-2xs'
                  : 'border hover:bg-indigo-500/15'
              }`}
              style={pn === currentPage ? undefined : { borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              {pn}
            </button>
          ) : (
            <span key={`ellipsis-${idx}`} className="px-1 text-slate-400 font-medium">…</span>
          )
        )}

        <button
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="w-7 h-7 flex items-center justify-center rounded-none border transition-colors disabled:opacity-30 disabled:cursor-not-allowed hover:bg-indigo-500/15 cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
