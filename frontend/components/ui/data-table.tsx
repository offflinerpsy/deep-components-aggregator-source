"use client";

import React, { useState, useMemo } from "react";
import { ChevronUp, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type DataTableColumn<T> = {
  key: keyof T | string;
  header: string;
  sortable?: boolean;
  filterable?: boolean;
  render?: (value: any, row: T) => React.ReactNode;
  width?: string;
  className?: string;
  headerClassName?: string;
  hideOnMobile?: boolean;
};

export type DataTableProps<T> = {
  data: T[];
  columns: DataTableColumn<T>[];
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  itemsPerPage?: number;
  showPagination?: boolean;
  striped?: boolean;
  hoverable?: boolean;
  bordered?: boolean;
  compact?: boolean;
  loading?: boolean;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  onRowClick?: (row: T, index: number) => void;
  // Дополнительные слоты
  headerSlot?: React.ReactNode;
  mobileCardRender?: (row: T, index: number) => React.ReactNode;
  // Expandable row контент (для desktop)
  expandedRowRender?: (row: T, index: number) => React.ReactNode;
  expandedRowKeys?: Set<string>;
  getRowKey?: (row: T) => string;
  // Внешнее управление сортировкой
  externalSort?: {
    key: string | null;
    direction: "asc" | "desc";
    onSort: (key: string) => void;
  };
};

export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  className,
  searchable = false,
  searchPlaceholder = "Поиск...",
  itemsPerPage = 20,
  showPagination = true,
  striped = false,
  hoverable = true,
  bordered = true,
  compact = false,
  loading = false,
  emptyMessage = "Нет данных для отображения",
  emptyIcon,
  onRowClick,
  headerSlot,
  mobileCardRender,
  expandedRowRender,
  expandedRowKeys,
  getRowKey,
  externalSort,
}: DataTableProps<T>) {
  const [search, setSearch] = useState("");
  const [internalSortConfig, setInternalSortConfig] = useState<{
    key: string | null;
    direction: "asc" | "desc";
  }>({ key: null, direction: "asc" });
  const [currentPage, setCurrentPage] = useState(1);

  // Используем внешнюю сортировку если передана
  const sortConfig = externalSort 
    ? { key: externalSort.key, direction: externalSort.direction }
    : internalSortConfig;

  // Фильтрация по глобальному поиску
  const filteredData = useMemo(() => {
    if (!search) return data;
    return data.filter((row) =>
      columns.some((column) => {
        const value = row[column.key as keyof T];
        return value?.toString().toLowerCase().includes(search.toLowerCase());
      })
    );
  }, [data, search, columns]);

  // Сортировка
  const sortedData = useMemo(() => {
    if (!sortConfig.key) return filteredData;

    return [...filteredData].sort((a, b) => {
      const aValue = a[sortConfig.key as keyof T];
      const bValue = b[sortConfig.key as keyof T];

      // Числа
      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return sortConfig.direction === "asc" ? aValue - bValue : bValue - aValue;
      }
      
      // null/undefined в конец
      if (aValue == null) return 1;
      if (bValue == null) return -1;

      // Строки
      const aStr = String(aValue).toLowerCase();
      const bStr = String(bValue).toLowerCase();
      
      if (aStr < bStr) return sortConfig.direction === "asc" ? -1 : 1;
      if (aStr > bStr) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredData, sortConfig]);

  // Пагинация
  const paginatedData = useMemo(() => {
    if (!showPagination) return sortedData;
    const startIndex = (currentPage - 1) * itemsPerPage;
    return sortedData.slice(startIndex, startIndex + itemsPerPage);
  }, [sortedData, currentPage, itemsPerPage, showPagination]);

  const totalPages = Math.ceil(sortedData.length / itemsPerPage);

  const handleSort = (key: string) => {
    if (externalSort) {
      externalSort.onSort(key);
    } else {
      setInternalSortConfig((current) => ({
        key,
        direction: current.key === key && current.direction === "asc" ? "desc" : "asc",
      }));
    }
  };

  // Loading skeleton
  if (loading) {
    return (
      <div className={cn("w-full bg-card rounded-2xl", bordered && "border border-border", className)}>
        <div className="animate-pulse p-6">
          {searchable && <div className="mb-6 h-11 bg-muted rounded-xl"></div>}
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="bg-muted/30 h-14"></div>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-20 border-t border-border bg-card"></div>
            ))}
          </div>
          {showPagination && (
            <div className="mt-6 flex justify-between items-center">
              <div className="h-4 bg-muted rounded w-48"></div>
              <div className="flex gap-2">
                <div className="h-9 w-24 bg-muted rounded-lg"></div>
                <div className="h-9 w-9 bg-muted rounded-lg"></div>
                <div className="h-9 w-24 bg-muted rounded-lg"></div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const desktopColumns = columns.filter(col => !col.hideOnMobile);

  return (
    <div className={cn("w-full", className)}>
      {/* Header slot (фильтры и т.д.) */}
      {headerSlot}
      
      {/* Search */}
      {searchable && (
        <div className="mb-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2.5 border border-input rounded-xl bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all"
            />
          </div>
        </div>
      )}

      {paginatedData.length === 0 ? (
        <div className={cn("bg-card rounded-xl p-12 text-center", bordered && "border border-border")}>
          <div className="max-w-md mx-auto">
            {emptyIcon || (
              <svg className="w-16 h-16 mx-auto mb-4 text-muted-foreground/30" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
            )}
            <p className="text-muted-foreground">{emptyMessage}</p>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className={cn("hidden md:block bg-card rounded-xl overflow-hidden", bordered && "border border-border")}>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-muted/30 border-b border-border">
                    {desktopColumns.map((column) => (
                      <th
                        key={String(column.key)}
                        className={cn(
                          "text-left font-semibold text-xs uppercase tracking-wider text-muted-foreground",
                          compact ? "px-3 py-3" : "px-4 py-4",
                          column.sortable && "cursor-pointer hover:text-foreground transition-colors select-none",
                          column.headerClassName
                        )}
                        onClick={() => column.sortable && handleSort(String(column.key))}
                        style={column.width ? { width: column.width, minWidth: column.width } : undefined}
                      >
                        <div className="flex items-center gap-2">
                          <span>{column.header}</span>
                          {column.sortable && (
                            <div className="flex flex-col -space-y-1">
                              <ChevronUp
                                className={cn(
                                  "h-3 w-3 transition-colors",
                                  sortConfig.key === column.key && sortConfig.direction === "asc"
                                    ? "text-primary"
                                    : "text-muted-foreground/30"
                                )}
                              />
                              <ChevronDown
                                className={cn(
                                  "h-3 w-3 transition-colors",
                                  sortConfig.key === column.key && sortConfig.direction === "desc"
                                    ? "text-primary"
                                    : "text-muted-foreground/30"
                                )}
                              />
                            </div>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedData.map((row, index) => {
                    const rowKey = getRowKey?.(row) ?? String(index);
                    const isExpanded = expandedRowKeys?.has(rowKey) ?? false;
                    
                    return (
                      <React.Fragment key={rowKey}>
                        <tr
                          className={cn(
                            "bg-card transition-colors",
                            striped && index % 2 === 0 && "bg-muted/10",
                            hoverable && "hover:bg-muted/30",
                            onRowClick && "cursor-pointer",
                            isExpanded && "bg-muted/20"
                          )}
                          onClick={() => onRowClick?.(row, index)}
                        >
                          {desktopColumns.map((column) => (
                            <td
                              key={String(column.key)}
                              className={cn(
                                "text-sm",
                                compact ? "px-3 py-2" : "px-4 py-4",
                                column.className
                              )}
                            >
                              {column.render
                                ? column.render(row[column.key as keyof T], row)
                                : String(row[column.key as keyof T] ?? "")}
                            </td>
                          ))}
                        </tr>
                        {isExpanded && expandedRowRender && (
                          <tr>
                            <td colSpan={desktopColumns.length} className="p-0">
                              <div className="px-4 pb-4 pt-0 bg-muted/10 border-b border-border">
                                {expandedRowRender(row, index)}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {paginatedData.map((row, index) => (
              mobileCardRender ? (
                <div key={index}>{mobileCardRender(row, index)}</div>
              ) : (
                <div
                  key={index}
                  onClick={() => onRowClick?.(row, index)}
                  className={cn(
                    "bg-card rounded-xl p-4 border border-border",
                    onRowClick && "cursor-pointer active:scale-[0.99] transition-transform"
                  )}
                >
                  {columns.map((column) => (
                    <div key={String(column.key)} className="flex justify-between py-1">
                      <span className="text-sm text-muted-foreground">{column.header}:</span>
                      <span className="text-sm font-medium">
                        {column.render
                          ? column.render(row[column.key as keyof T], row)
                          : String(row[column.key as keyof T] ?? "")}
                      </span>
                    </div>
                  ))}
                </div>
              )
            ))}
          </div>
        </>
      )}

      {/* Pagination */}
      {showPagination && totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6">
          <div className="text-sm text-muted-foreground order-2 sm:order-1">
            {(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, sortedData.length)} из {sortedData.length}
          </div>
          <div className="flex items-center gap-2 order-1 sm:order-2">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-4 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Назад
            </button>
            <div className="hidden sm:flex items-center gap-1">
              {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => {
                const pageNumber =
                  currentPage <= 3
                    ? i + 1
                    : currentPage >= totalPages - 2
                      ? totalPages - 4 + i
                      : currentPage - 2 + i;

                if (pageNumber < 1 || pageNumber > totalPages) return null;

                return (
                  <button
                    key={pageNumber}
                    onClick={() => setCurrentPage(pageNumber)}
                    className={cn(
                      "w-9 h-9 text-sm border border-input rounded-lg hover:bg-muted transition-colors",
                      currentPage === pageNumber &&
                        "bg-primary text-primary-foreground border-primary hover:bg-primary/90"
                    )}
                  >
                    {pageNumber}
                  </button>
                );
              })}
            </div>
            <span className="sm:hidden text-sm text-muted-foreground">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="px-4 py-2 text-sm border border-input rounded-lg hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Далее
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
