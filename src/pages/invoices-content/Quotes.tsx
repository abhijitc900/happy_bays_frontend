import { useEffect, useState } from "react";
import { Eye, FileText, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";

import styles from "./invoices.module.css";
import quoteStyles from "./invoicesQuotes.module.css";
import { apiCallWithToken } from "../../axios/apiCall";
import useDebounce from "../../hooks/useDebounce";
import { toast } from "sonner";
import ConfirmModal from "../../components/modal/ConfirmationModal";

type Service = "Detailing" | "PPF" | "Tinting";

type QuoteItem = {
  id: number;
  quoteNumber: string;
  customer: string;
  phone: string;
  vehicle: string;
  service: Service;
  created: string; // YYYY-MM-DD
  modified: string; // YYYY-MM-DD
  total: number;
};

type ApiQuote = {
  id: number;
  quote_number: string;
  quote_date: string;
  customer_name: string;
  customer_phone: string;
  service_name: string;
  vehicle_year: number | null;
  make?: { make_name: string } | null;
  make_model?: { model_name: string } | null;
  total: string;
  updated_at: string;
};

type Pagination = {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
};

const PER_PAGE = 20;

const SERVICE_CLASS: Record<Service, string> = {
  Detailing: quoteStyles.detailing,
  PPF: quoteStyles.ppf,
  Tinting: quoteStyles.tinting,
};

const normalizeService = (name: string): Service => {
  const n = (name || "").toLowerCase();
  if (n.includes("detail")) return "Detailing";
  if (n.includes("ppf")) return "PPF";
  if (n.includes("tint")) return "Tinting";
  return "PPF";
};

const mapQuote = (q: ApiQuote): QuoteItem => ({
  id: q.id,
  quoteNumber: q.quote_number,
  customer: q.customer_name,
  phone: q.customer_phone,
  vehicle: [q.vehicle_year, q.make?.make_name, q.make_model?.model_name]
    .filter(Boolean)
    .join(" "),
  service: normalizeService(q.service_name),
  created: q.quote_date,
  modified: q.updated_at?.slice(0, 10) ?? q.quote_date,
  total: Number(q.total),
});

const formatMoney = (amount: number) => `$${amount.toFixed(2)}`;

function QuoteTableSkeletonRows() {
  return (
    <>
      {Array.from({ length: 8 }).map((_, index) => (
        <tr key={`quote-skeleton-${index}`}>
          <td><Skeleton width={70} height={14} /></td>
          <td><Skeleton width={150} height={14} /></td>
          <td><Skeleton width={120} height={14} /></td>
          <td><Skeleton width={90} height={24} borderRadius={999} /></td>
          <td><Skeleton width={80} height={14} /></td>
          <td><Skeleton width={80} height={14} /></td>
          <td><Skeleton width={70} height={14} /></td>
          <td>
            <div style={{ display: "flex", gap: 8 }}>
              <Skeleton width={28} height={28} borderRadius={8} />
              <Skeleton width={28} height={28} borderRadius={8} />
              <Skeleton width={28} height={28} borderRadius={8} />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

export default function Quotes() {
  const navigate = useNavigate();

  const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasFetched, setHasFetched] = useState(false);
  const [error, setError] = useState("");

  const [quoteNumber, setQuoteNumber] = useState("");
  const [quoteDate, setQuoteDate] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
const [deleting, setDeleting] = useState(false);

  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,
    lastPage: 1,
    perPage: PER_PAGE,
    total: 0,
  });

  const debouncedQuoteNumber = useDebounce(quoteNumber, 500);
  const debouncedCustomerName = useDebounce(customerName, 500);
  const debouncedCustomerPhone = useDebounce(customerPhone, 500);

  const goToView = (id: number) => navigate(`/quotes/${id}`);

  const fetchQuotes = async (page = 1, signal?: AbortSignal) => {
    setLoading(true);
    setHasFetched(false);
    setError("");

    try {
      const params = new URLSearchParams();
      params.set("per_page", String(PER_PAGE));
      params.set("page", String(page));
      params.set("quote_number", debouncedQuoteNumber.trim());
      params.set("quote_date", quoteDate);
      params.set("customer_name", debouncedCustomerName.trim());
      params.set("customer_phone", debouncedCustomerPhone.trim());

      const res = await apiCallWithToken({
        url: `/quotes?${params.toString()}`,
        signal,
      });

      // helper body seedha de ya axios-style (.data) dono chalega
      const body = res?.success !== undefined ? res : res?.data;

      if (!body?.success) {
        setQuotes([]);
        setError(body?.message || "Failed to load quotes");
        return;
      }

      const responseData = body.data || {};
      const listData = Array.isArray(responseData.data) ? responseData.data : [];

      setQuotes((listData as ApiQuote[]).map(mapQuote));

      setPagination({
        currentPage: responseData.current_page || page,
        lastPage: responseData.last_page || 1,
        perPage: responseData.per_page || PER_PAGE,
        total: responseData.total || listData.length || 0,
      });
    } catch (err: any) {
      if (err?.name !== "AbortError" && err?.name !== "CanceledError") {
        console.error("Error fetching quotes:", err);
        setQuotes([]);
        setError((err as Error).message || "Something went wrong");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setHasFetched(true);
      }
    }
  };

  // filter badalte hi page 1 se dobara fetch
  useEffect(() => {
    const controller = new AbortController();
    fetchQuotes(1, controller.signal);
    return () => controller.abort();
  }, [
    debouncedQuoteNumber,
    quoteDate,
    debouncedCustomerName,
    debouncedCustomerPhone,
  ]);

  const handleResetFilters = () => {
    setQuoteNumber("");
    setQuoteDate("");
    setCustomerName("");
    setCustomerPhone("");
  };

 const handleConfirmDelete = async () => {
  if (deleteId === null) return;
  setDeleting(true);

  try {
    const res = await apiCallWithToken({
      url: `/quotes/${deleteId}`,
      method: "DELETE",
    });

    const body = res?.success !== undefined ? res : res?.data;

    if (!body?.success) {
      toast.error(body?.message || "Failed to delete quote");
      return;
    }

    toast.success(body.message || "Quote deleted successfully");
    setDeleteId(null);

    // page ka last item delete hua to pichhle page par jao
    const page =
      quotes.length === 1 && pagination.currentPage > 1
        ? pagination.currentPage - 1
        : pagination.currentPage;

    await fetchQuotes(page);
  } catch (err: any) {
    toast.error(
      err?.response?.data?.message || err?.message || "Failed to delete quote",
    );
  } finally {
    setDeleting(false);
  }
};

  const isTableLoading = loading || !hasFetched;
const hasFilters = !!(
  quoteNumber ||
  quoteDate ||
  customerName ||
  customerPhone
);
  return (
    <>
      <div className={styles.searchCard}>
        <div className={styles.searchHeader}>
          <div>
            <p className={styles.searchTitle}>SEARCH QUOTES</p>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              className={quoteStyles.addBtn}
              onClick={() => navigate("/quotes/new")}
            >
              <Plus size={16} />
              Add Quote
            </button>
          </div>
        </div>

        <div className={styles.filterGrid}>
          <label className={styles.filterField}>
            <span>QUOTE ID</span>
            <input
              type="text"
              placeholder="Q-1001"
              value={quoteNumber}
              onChange={(e) => setQuoteNumber(e.target.value)}
            />
          </label>

          <label className={styles.filterField}>
            <span>QUOTE DATE</span>
            <input
              type="date"
              value={quoteDate}
              onChange={(e) => setQuoteDate(e.target.value)}
            />
          </label>

          <label className={styles.filterField}>
            <span>CUSTOMER NAME</span>
            <input
              type="text"
              placeholder="Search name…"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </label>

          <label className={styles.filterField}>
            <span>CUSTOMER PHONE</span>
            <input
              type="text"
              placeholder="Search phone…"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div className={styles.tableWrapOuter}>
        <div className={styles.tableCard}>
          <div className={styles.tableTop}>
            <p>
              {isTableLoading ? (
                <Skeleton width={135} height={16} />
              ) : (
                <>
                 {}
                </>
              )}
            </p>
          </div>

          <div className={styles.tableWrap}>
            <table
              className={`${styles.invoiceTable} ${quoteStyles.quoteTable}`}
            >
              <thead>
                <tr>
                  <th>QUOTE #</th>
                  <th>CUSTOMER</th>
                  <th>VEHICLE</th>
                  <th>SERVICE</th>
                  <th>CREATED</th>
                  <th>MODIFIED</th>
                  <th>TOTAL</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {isTableLoading ? (
                  <QuoteTableSkeletonRows />
                ) : quotes.length > 0 ? (
                  quotes.map((quote) => (
                    <tr
                      key={quote.id}
                      className={quoteStyles.clickableRow}
                      onClick={() => goToView(quote.id)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") goToView(quote.id);
                      }}
                    >
                      <td className={styles.monoText}>
                        <strong className={quoteStyles.quoteNumber}>
                          {quote.quoteNumber}
                        </strong>
                      </td>

                      <td>
                        <div className={quoteStyles.customerName}>
                          {quote.customer}
                        </div>
                        <div className={quoteStyles.customerPhone}>
                          {quote.phone}
                        </div>
                      </td>

                      <td>{quote.vehicle}</td>

                      <td>
                        <span
                          className={`${styles.serviceBadge} ${quoteStyles.serviceTag} ${SERVICE_CLASS[quote.service]}`}
                        >
                          {quote.service}
                        </span>
                      </td>

                      <td className={quoteStyles.dateText}>{quote.created}</td>
                      <td className={quoteStyles.dateText}>{quote.modified}</td>

                      <td>
                        <strong
                          className={`${styles.moneyText} ${styles.monoText}`}
                        >
                          {formatMoney(quote.total)}
                        </strong>
                      </td>

                      <td onClick={(e) => e.stopPropagation()}>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={styles.actionBtn}
                            aria-label={`View ${quote.quoteNumber}`}
                            onClick={() => goToView(quote.id)}
                          >
                            <Eye size={15} />
                          </button>

                          <button
                            type="button"
                            className={`${styles.actionBtn} ${styles.actionEditBtn}`}
                            aria-label={`Edit ${quote.quoteNumber}`}
                            onClick={() => navigate(`/quotes/${quote.id}/edit`)}
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            className={`${styles.actionBtn} ${styles.actionTrashEditBtn}`}
                            aria-label={`Delete ${quote.quoteNumber}`}
                           onClick={() => setDeleteId(quote.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                 <tr>
  <td colSpan={8} className={styles.emptyCell}>
    <div className={quoteStyles.emptyState}>
      <FileText size={28} className={quoteStyles.emptyIcon} />
      <p className={quoteStyles.emptyTitle}>
        {error
          ? error
          : hasFilters
            ? "No quotes match your search."
            : "No quotes yet."}
      </p>
      <p className={quoteStyles.emptyText}>
        Create a quote without affecting appointments or invoices.
      </p>
    </div>
  </td>
</tr>
                )}
              </tbody>
            </table>
          </div>
{deleteId !== null && (
  <ConfirmModal
    open
    title="Delete quote?"
    onConfirm={handleConfirmDelete}
    onCancel={() => setDeleteId(null)}
    loading={deleting}
  />
)}
          {!isTableLoading && pagination.lastPage > 1 && (
            <div className={styles.paginationBar}>
              <button
                type="button"
                disabled={pagination.currentPage <= 1}
                onClick={() => fetchQuotes(pagination.currentPage - 1)}
              >
                Previous
              </button>

              <span>
                Page {pagination.currentPage} of {pagination.lastPage}
              </span>

              <button
                type="button"
                disabled={pagination.currentPage >= pagination.lastPage}
                onClick={() => fetchQuotes(pagination.currentPage + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}