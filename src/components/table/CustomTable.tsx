import { useMemo, useState } from "react";
import styles from "./table.module.css";
import { ArrowDown, ArrowUp } from "lucide-react";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";

export type Column<T> = {
  key: keyof T | string;
  label: string;
  width?: string;
  sortable?: boolean;
  render?: (row: T, index?: number) => React.ReactNode;
  sortValue?: (row: T) => string | number;
};

export type Pagination = {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
  from: number;
  to: number;
  links: {
    url: string | null;
    label: string;
    page: number | null;
    active: boolean;
  }[];
};

type Props<T> = {
  columns: Column<T>[];
  data: T[] | null;
  loading?: boolean;
  pagination?: Pagination;
  onPageChange?: (page: number) => void;
  onRowClick?: (row: T) => void;
  totalLabel?: string;
};

const getVisiblePages = (currentPage: number, lastPage: number) => {
  const pages: (number | "...")[] = [];

  if (!lastPage || lastPage <= 1) return [1];

  if (lastPage <= 7) {
    return Array.from({ length: lastPage }, (_, i) => i + 1);
  }

  pages.push(1);

  if (currentPage > 4) {
    pages.push("...");
  }

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(lastPage - 1, currentPage + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (currentPage < lastPage - 3) {
    pages.push("...");
  }

  if (!pages.includes(lastPage)) {
    pages.push(lastPage);
  }

  return pages;
};

export default function CustomTable<T extends Record<string, any>>({
  columns,
  data,
  loading = false,
  pagination,
  onPageChange,
  onRowClick,
  totalLabel = "items",
}: Props<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [direction, setDirection] = useState<"asc" | "desc">("asc");

  const skeletonRows = Array.from({ length: 8 });

  const currentPage = Number(pagination?.currentPage || 1);
  const lastPage = Math.max(Number(pagination?.lastPage || 1), 1);
  const total = Number(pagination?.total || 0);

  const canShowPagination = Boolean(pagination && total > 0);

  const sortedData = useMemo(() => {
    if (data == null) return null;
    if (!sortKey) return data;

    const column = columns.find((col) => col.key.toString() === sortKey);

    return [...data].sort((a, b) => {
      const valueA = column?.sortValue ? column.sortValue(a) : a[sortKey];
      const valueB = column?.sortValue ? column.sortValue(b) : b[sortKey];

      return direction === "asc"
        ? String(valueA ?? "").localeCompare(String(valueB ?? ""), undefined, {
            numeric: true,
          })
        : String(valueB ?? "").localeCompare(String(valueA ?? ""), undefined, {
            numeric: true,
          });
    });
  }, [data, sortKey, direction, columns]);

  const handleSort = (key: string, sortable?: boolean) => {
    if (!sortable) return;

    if (sortKey === key) {
      setDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setDirection("asc");
    }
  };

  const goToPage = (page: number) => {
    if (!onPageChange) return;
    if (loading) return;
    if (page < 1 || page > lastPage) return;
    if (page === currentPage) return;

    onPageChange(page);
  };

  const handleRowClick = (row: T) => {
    if (!onRowClick) return;
    onRowClick(row);
  };

  return (
    <div className={styles.tableWrapper}>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              {columns.map((col) => {
                const key = col.key.toString();
                const isSorted = sortKey === key;

                return (
                  <th
                    key={key}
                    style={col.width ? { width: col.width } : undefined}
                    onClick={() => handleSort(key, col.sortable)}
                    className={col.sortable ? styles.sortable : ""}
                  >
                    {col.label}

                    {isSorted &&
                      (direction === "asc" ? (
                        <ArrowUp className={styles.sortArrows} size={12} />
                      ) : (
                        <ArrowDown className={styles.sortArrows} size={12} />
                      ))}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              skeletonRows.map((_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`}>
                  {columns.map((col, colIndex) => (
                    <td
                      key={`skeleton-${rowIndex}-${colIndex}`}
                      style={col.width ? { width: col.width } : undefined}
                    >
                      <Skeleton height={20} />
                    </td>
                  ))}
                </tr>
              ))
            ) : !loading && sortedData?.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  style={{
                    textAlign: "center",
                    verticalAlign: "middle",
                    color: "#94a3b8",
                    fontSize: 14,
                    padding: "40px 0",
                  }}
                >
                  No data found
                </td>
              </tr>
            ) : (
              sortedData?.map((row, rowIndex) => (
                <tr
                  key={row.id ?? row.customer_id ?? rowIndex}
                  onClick={() => handleRowClick(row)}
                  className={onRowClick ? styles.clickableRow : ""}
                >
                  {columns.map((col) => {
                    const key = col.key.toString();

                    return (
                      <td
                        key={key}
                        style={col.width ? { width: col.width } : undefined}
                      >
                        {col.render ? col.render(row, rowIndex) : row[key]}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {canShowPagination && (
        <div className={styles.paginationFooter}>
          <div className={styles.paginationInfo}>
            {currentPage}/{lastPage} &middot; {total} {totalLabel}
          </div>

          <div className={styles.paginationControls}>
            <button
              type="button"
              className={styles.pageArrow}
              disabled={currentPage === 1 || loading}
              onClick={() => goToPage(currentPage - 1)}
            >
              ‹
            </button>

            {getVisiblePages(currentPage, lastPage).map((page, index) =>
              page === "..." ? (
                <span key={`dots-${index}`} className={styles.pageDots}>
                  ...
                </span>
              ) : (
                <button
                  type="button"
                  key={page}
                  className={
                    page === currentPage ? styles.pageActive : styles.pageBtn
                  }
                  disabled={loading || page === currentPage}
                  onClick={() => goToPage(page)}
                >
                  {page}
                </button>
              ),
            )}

            <button
              type="button"
              className={styles.pageArrow}
              disabled={currentPage === lastPage || loading}
              onClick={() => goToPage(currentPage + 1)}
            >
              ›
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
