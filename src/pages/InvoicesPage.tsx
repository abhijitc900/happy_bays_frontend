import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  Pencil,
  Printer,
  Search,
  Trash2,
} from "lucide-react";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";

import styles from "./invoices-content/invoices.module.css";
import quoteStyles from "./invoices-content/invoicesQuotes.module.css";
import BrandSettings from "./invoices-content/BrandSettings";
import ShiftReport from "./invoices-content/ShiftReport";
import Quotes from "./invoices-content/Quotes";
import { apiCallWithToken } from "../axios/apiCall";
import useDebounce from "../hooks/useDebounce";
import ConfirmModal from "../components/modal/ConfirmationModal";
import { useRole } from "../hooks/useRole";

type Tab = "All Invoices" | "Quotes" | "Shift Report" | "Brand Settings";

const TABS: Tab[] = ["All Invoices", "Quotes", "Shift Report", "Brand Settings"];

type InvoiceItem = {
  id?: number | string;
  invoice_id?: number | string;
  appt_id?: number | string;
  invoice_code?: number | string;
  invoice_date?: string;
  customer_name?: string;
  customer_phone?: string;
  gross_total?: number | string;
  total?: number | string;
  service_name?: string;

  car_color?: string;
  car_plate_no?: string;
  plate_no?: string;
  plate_number?: string;
  plate?: string;

  discount_type?: "FIXED" | "PERCENTAGE" | "amount" | "percent" | "$" | "%";
  discount_value?: number | string;
  discount?: number | string;

  service?: {
    service_id?: number;
    service_name?: string;
  };

  customer?: {
    customer_name?: string;
    customer_phone?: string;
  };
};

type Pagination = {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
};

type DeleteInvoiceModalInfo = {
  isOpen: boolean;
  invoiceId: number | string;
  invoiceCode?: number | string;
} | null;

type SortKey =
  | "invoice_code"
  | "invoice_date"
  | "customer_name"
  | "customer_phone"
  | "service_name"
  | "gross_total";

type SortDirection = "asc" | "desc";

type SortConfig = {
  key: SortKey;
  direction: SortDirection;
};

const getInvoiceCode = (invoice: InvoiceItem) => {
  return invoice.invoice_code || invoice.id || "—";
};

const getInvoiceId = (invoice?: InvoiceItem | null) => {
  return invoice?.invoice_id || invoice?.invoice_code || invoice?.id;
};

const getCustomerName = (invoice: InvoiceItem) => {
  return invoice.customer_name || invoice.customer?.customer_name || "—";
};

const getCustomerPhone = (invoice: InvoiceItem) => {
  return invoice.customer_phone || invoice.customer?.customer_phone || "—";
};

const getServiceName = (invoice: InvoiceItem) => {
  return invoice.service?.service_name || invoice.service_name || "—";
};
const getServiceClass = (name: string) => {
  const n = (name || "").toLowerCase();
  if (n.includes("detail")) return quoteStyles.detailing;
  if (n.includes("ppf")) return quoteStyles.ppf;
  if (n.includes("tint")) return quoteStyles.tinting;
  return ""; // unknown service keeps the default badge look
};
const getTotal = (invoice: InvoiceItem) => {
  return invoice.gross_total ?? invoice.total ?? 0;
};

const formatMoney = (amount?: number | string) => {
  const value = Number(amount || 0);

  if (Number.isNaN(value)) {
    return "$0.00";
  }

  return `$${value.toFixed(2)}`;
};

const formatDate = (date?: string) => {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toISOString().slice(0, 10);
};

const getSortValue = (invoice: InvoiceItem, key: SortKey) => {
  switch (key) {
    case "invoice_code":
      return Number(getInvoiceCode(invoice)) || 0;

    case "invoice_date":
      return invoice.invoice_date
        ? new Date(invoice.invoice_date).getTime()
        : 0;

    case "customer_name":
      return getCustomerName(invoice).toLowerCase();

    case "customer_phone":
      return getCustomerPhone(invoice).toLowerCase();

    case "service_name":
      return getServiceName(invoice).toLowerCase();

    case "gross_total":
      return Number(getTotal(invoice)) || 0;

    default:
      return "";
  }
};

const compareValues = (
  firstValue: string | number,
  secondValue: string | number,
) => {
  if (typeof firstValue === "number" && typeof secondValue === "number") {
    return firstValue - secondValue;
  }

  return String(firstValue).localeCompare(String(secondValue));
};

function InvoiceTableSkeletonRows() {
  return (
    <>
      {Array.from({ length: 8 }).map((_, index) => (
        <tr key={`invoice-skeleton-${index}`}>
          <td>
            <Skeleton width={70} height={14} />
          </td>

          <td>
            <Skeleton width={90} height={14} />
          </td>

          <td>
            <Skeleton width={150} height={14} />
          </td>

          <td>
            <Skeleton width={110} height={14} />
          </td>

          <td>
            <Skeleton width={105} height={24} borderRadius={999} />
          </td>

          <td>
            <Skeleton width={80} height={14} />
          </td>

          <td>
            <div style={{ display: "flex", gap: 8 }}>
              <Skeleton width={28} height={28} borderRadius={8} />
              <Skeleton width={28} height={28} borderRadius={8} />
              <Skeleton width={28} height={28} borderRadius={8} />
            </div>
          </td>

          <td>
            <Skeleton width={28} height={28} borderRadius={8} />
          </td>
        </tr>
      ))}
    </>
  );
}

function AllInvoices() {
  const navigate = useNavigate();
  const { isAdmin } = useRole();
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasFetched, setHasFetched] = useState(false);

  const [invoiceCode, setInvoiceCode] = useState("");
  const [invoiceDate, setInvoiceDate] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [deleteModalInfo, setDeleteModalInfo] =
    useState<DeleteInvoiceModalInfo>(null);
  const [deletingInvoice, setDeletingInvoice] = useState(false);

  const [sortConfig, setSortConfig] = useState<SortConfig>({
    key: "invoice_code",
    direction: "desc",
  });

  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,
    lastPage: 1,
    perPage: 20,
    total: 0,
  });

  const [showEditModal, setShowEditModal] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceItem | null>(
    null,
  );

  const [carColor, setCarColor] = useState("");
  const [plateNo, setPlateNo] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE",
  );
  const [discountValue, setDiscountValue] = useState("");

  const [editErrors, setEditErrors] = useState({
    carColor: "",
    plateNo: "",
    discountValue: "",
    invoiceId: "",
    submit: "",
  });

  const [savingInvoice, setSavingInvoice] = useState(false);

  const debouncedInvoiceCode = useDebounce(invoiceCode, 500);
  const debouncedCustomerName = useDebounce(customerName, 500);
  const debouncedCustomerPhone = useDebounce(customerPhone, 500);

  const sortedInvoices = useMemo(() => {
    const clonedInvoices = [...invoices];

    clonedInvoices.sort((firstInvoice, secondInvoice) => {
      const firstValue = getSortValue(firstInvoice, sortConfig.key);
      const secondValue = getSortValue(secondInvoice, sortConfig.key);
      const result = compareValues(firstValue, secondValue);

      return sortConfig.direction === "asc" ? result : -result;
    });

    return clonedInvoices;
  }, [invoices, sortConfig]);

  const handleOpenInvoice = (invoice: InvoiceItem) => {
    if (!invoice.appt_id) {
      console.error("Appointment ID missing:", invoice);
      return;
    }

    navigate(`/invoice/${invoice.appt_id}`, {
      state: {
        appt_id: invoice.appt_id,
        invoice,
      },
    });
  };

  const handleOpenEditModal = (invoice: InvoiceItem) => {
    setEditingInvoice(invoice);

    setCarColor(invoice.car_color || "");
    setPlateNo(
      invoice.car_plate_no ||
        invoice.plate_no ||
        invoice.plate_number ||
        invoice.plate ||
        "",
    );

    setDiscountType(
      invoice.discount_type === "FIXED" ||
        invoice.discount_type === "$" ||
        invoice.discount_type === "amount"
        ? "FIXED"
        : "PERCENTAGE",
    );

    setDiscountValue(String(invoice.discount_value ?? invoice.discount ?? ""));

    setEditErrors({
      carColor: "",
      plateNo: "",
      discountValue: "",
      invoiceId: "",
      submit: "",
    });

    setShowEditModal(true);
  };

  const handleCloseEditModal = () => {
    if (savingInvoice) return;

    setShowEditModal(false);
    setEditingInvoice(null);
    setCarColor("");
    setPlateNo("");
    setDiscountType("PERCENTAGE");
    setDiscountValue("");

    setEditErrors({
      carColor: "",
      plateNo: "",
      discountValue: "",
      invoiceId: "",
      submit: "",
    });
  };

  const validateEditInvoiceForm = () => {
    const errors = {
      carColor: "",
      plateNo: "",
      discountValue: "",
      invoiceId: "",
      submit: "",
    };

    const invoiceId = getInvoiceId(editingInvoice);
    const discountNumber = Number(discountValue);

    if (!invoiceId) {
      errors.invoiceId = "Invoice ID is missing.";
    }

    if (!carColor.trim()) {
      errors.carColor = "Car color is required.";
    }

    if (!plateNo.trim()) {
      errors.plateNo = "Plate number is required.";
    }

    if (discountValue === "") {
      errors.discountValue = "Discount value is required.";
    } else if (Number.isNaN(discountNumber)) {
      errors.discountValue = "Discount value must be a valid number.";
    } else if (discountNumber < 0) {
      errors.discountValue = "Discount value cannot be negative.";
    } else if (discountNumber > 99) {
      errors.discountValue = "Discount value cannot be more than 2 digits.";
    }

    setEditErrors(errors);

    return !Object.values(errors).some(Boolean);
  };

  const handleSaveInvoiceDetails = async () => {
    if (!validateEditInvoiceForm()) {
      return;
    }

    const invoiceId = getInvoiceId(editingInvoice);
    const appointmentId = editingInvoice?.appt_id;

    if (!appointmentId) {
      setEditErrors((prev) => ({
        ...prev,
        submit: "Appointment ID is missing.",
      }));
      return;
    }

    const payload = {
      invoice_id: Number(invoiceId),
      discount_type: discountType,
      discount_value: Number(discountValue),
      car_color: carColor.trim(),
      car_plate_no: plateNo.trim(),
    };

    setSavingInvoice(true);

    try {
      const res = await apiCallWithToken({
        url: "/appointments/update-invoice",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        setEditErrors((prev) => ({
          ...prev,
          submit: res.message || "Failed to update invoice details.",
        }));
        return;
      }

      toast.success(res.message || "Appointment invoice updated successfully");

      setInvoices((prev) =>
        prev.map((invoice) => {
          if (String(getInvoiceId(invoice)) !== String(invoiceId)) {
            return invoice;
          }

          return {
            ...invoice,
            car_color: carColor.trim(),
            car_plate_no: plateNo.trim(),
            discount_type: discountType,
            discount_value: discountValue,
          };
        }),
      );

      setShowEditModal(false);
      setEditingInvoice(null);
      setCarColor("");
      setPlateNo("");
      setDiscountType("PERCENTAGE");
      setDiscountValue("");

      setEditErrors({
        carColor: "",
        plateNo: "",
        discountValue: "",
        invoiceId: "",
        submit: "",
      });

      navigate(`/invoice/${appointmentId}`, {
        state: {
          appt_id: appointmentId,
          invoice: {
            ...editingInvoice,
            car_color: carColor.trim(),
            car_plate_no: plateNo.trim(),
            discount_type: discountType,
            discount_value: discountValue,
          },
        },
      });
    } catch (error) {
      console.error("Error updating invoice:", error);

      setEditErrors((prev) => ({
        ...prev,
        submit: "Something went wrong while updating invoice.",
      }));
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleSort = (key: SortKey) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return {
          key,
          direction: prev.direction === "asc" ? "desc" : "asc",
        };
      }

      return {
        key,
        direction: "asc",
      };
    });
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortConfig.key !== key) {
      return <ArrowUpDown size={13} />;
    }

    return sortConfig.direction === "asc" ? (
      <ArrowUp size={13} />
    ) : (
      <ArrowDown size={13} />
    );
  };

  const SortHeader = ({
    label,
    sortKey,
  }: {
    label: string;
    sortKey: SortKey;
  }) => (
    <button
      type="button"
      className={`${styles.sortButton} ${
        sortConfig.key === sortKey ? styles.sortActive : ""
      }`}
      onClick={() => handleSort(sortKey)}
    >
      <span>{label}</span>
      <span className={styles.sortIcon}>{renderSortIcon(sortKey)}</span>
    </button>
  );

  const fetchInvoices = async (page = 1, signal?: AbortSignal) => {
    setLoading(true);
    setHasFetched(false);

    try {
      const params = new URLSearchParams();

      params.set("per_page", "20");
      params.set("page", String(page));
      params.set("invoice_code", debouncedInvoiceCode.trim());
      params.set("invoice_date", invoiceDate);
      params.set("customer_name", debouncedCustomerName.trim());
      params.set("customer_phone", debouncedCustomerPhone.trim());

      const res = await apiCallWithToken({
        url: `appointments/invoice-list?${params.toString()}`,
        signal,
      });

      if (!res.success) {
        setInvoices([]);
        return;
      }

      const responseData = res.data || {};
      const listData = responseData.data || responseData.invoices || [];

      setInvoices(Array.isArray(listData) ? listData : []);

      setPagination({
        currentPage: responseData.current_page || page,
        lastPage: responseData.last_page || 1,
        perPage: responseData.per_page || 20,
        total: responseData.total || listData.length || 0,
      });
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching invoices:", error);
        setInvoices([]);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setHasFetched(true);
      }
    }
  };

  const handleDeleteInvoiceClick = (invoice: InvoiceItem) => {
    const invoiceId = getInvoiceId(invoice);

    if (!invoiceId) {
      toast.error("Invoice ID is missing");
      return;
    }

    setDeleteModalInfo({
      isOpen: true,
      invoiceId,
      invoiceCode: getInvoiceCode(invoice),
    });
  };

  const handleCancelDeleteInvoice = () => {
    if (deletingInvoice) return;

    setDeleteModalInfo(null);
  };

  const confirmDeleteInvoice = async () => {
    if (!deleteModalInfo?.invoiceId) {
      toast.error("Invoice ID is missing");
      return;
    }

    try {
      setDeletingInvoice(true);

      const res = await apiCallWithToken({
        url: `/appointments/delete-invoice/${deleteModalInfo.invoiceId}`,
        method: "DELETE",
      });

      if (!res.success) {
        toast.error(res.message || "Failed to delete invoice");
        return;
      }

      toast.success(res.message || "Invoice deleted successfully");

      setDeleteModalInfo(null);

      const nextPage =
        invoices.length === 1 && pagination.currentPage > 1
          ? pagination.currentPage - 1
          : pagination.currentPage;

      fetchInvoices(nextPage);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      } else {
        toast.error("Something went wrong while deleting invoice");
      }

      console.error("Failed to delete invoice:", error);
    } finally {
      setDeletingInvoice(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchInvoices(1, controller.signal);

    return () => {
      controller.abort();
    };
  }, [
    debouncedInvoiceCode,
    invoiceDate,
    debouncedCustomerName,
    debouncedCustomerPhone,
  ]);

  const handleResetFilters = () => {
    setInvoiceCode("");
    setInvoiceDate("");
    setCustomerName("");
    setCustomerPhone("");
  };

  const handlePrintInvoice = (invoice: InvoiceItem) => {
    if (!invoice.appt_id) {
      console.error("Appointment ID missing:", invoice);
      return;
    }

    const baseUrl = import.meta.env.BASE_URL || "/";
    const cleanBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;

    window.open(
      `${cleanBaseUrl}invoice/${invoice.appt_id}?print=true`,
      "_blank",
    );
  };

  const isTableLoading = loading || !hasFetched;
  console.log("sortedInvoices", sortedInvoices);
  return (
    <>
      <div className={styles.searchCard}>
        <div className={styles.searchHeader}>
          <div>
            <p className={styles.searchTitle}>SEARCH INVOICES</p>
          </div>

          <button
            type="button"
            className={styles.clearBtn}
            onClick={handleResetFilters}
          >
            Clear
          </button>
        </div>

        <div className={styles.filterGrid}>
          <label className={styles.filterField}>
            <span>INVOICE ID</span>
            <input
              type="text"
              value={invoiceCode}
              onChange={(e) => setInvoiceCode(e.target.value)}
            />
          </label>

          <label className={styles.filterField}>
            <span>INVOICE DATE</span>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
            />
          </label>

          <label className={styles.filterField}>
            <span>CUSTOMER NAME</span>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </label>

          <label className={styles.filterField}>
            <span>CUSTOMER PHONE</span>
            <input
              type="text"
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
                  <Search size={14} />
                  {pagination.total} invoices found
                </>
              )}
            </p>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.invoiceTable}>
              <thead>
                <tr>
                  <th>
                    <SortHeader label="INV #" sortKey="invoice_code" />
                  </th>
                  <th>
                    <SortHeader label="DATE" sortKey="invoice_date" />
                  </th>
                  <th>
                    <SortHeader label="CUSTOMER" sortKey="customer_name" />
                  </th>
                  <th>
                    <SortHeader label="PHONE" sortKey="customer_phone" />
                  </th>
                  <th>
                    <SortHeader label="SERVICE" sortKey="service_name" />
                  </th>
                  <th>
                    <SortHeader label="TOTAL" sortKey="gross_total" />
                  </th>
                  <th>ACTIONS</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {isTableLoading ? (
                  <InvoiceTableSkeletonRows />
                ) : sortedInvoices.length > 0 ? (
                  sortedInvoices.map((invoice) => (
                    <tr
                      key={`${getInvoiceCode(invoice)}-${invoice.appt_id}`}
                      className={styles.clickableRow}
                      onClick={() => handleOpenInvoice(invoice)}
                    >
                      <td>
                        <strong style={{ fontWeight: 700 }}>#{getInvoiceCode(invoice)}</strong>
                      </td>

                      <td>{formatDate(invoice.invoice_date)}</td>

                      <td>{getCustomerName(invoice)}</td>

                      <td className={styles.monoText}>
                        {getCustomerPhone(invoice)}
                      </td>

                      <td>
                        <span className={`${styles.serviceBadge} ${quoteStyles.serviceTag} ${getServiceClass(getServiceName(invoice))}`}>
                          {getServiceName(invoice)}
                        </span>
                      </td>

                      <td>
                        <strong className={styles.moneyText}>
                          {formatMoney(getTotal(invoice))}
                        </strong>
                      </td>

                      <td>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={`${styles.actionBtn} ${styles.actionEditBtn}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditModal(invoice);
                            }}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className={`${styles.actionBtn} ${styles.actionInvoiceBtn}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePrintInvoice(invoice);
                            }}
                          >
                            <Printer size={15} />
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              className={`${styles.actionBtn} ${styles.actionTrashEditBtn}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteInvoiceClick(invoice);
                              }}
                              disabled={deletingInvoice}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>

                      <td>
                        <button
                          type="button"
                          className={styles.nextBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenInvoice(invoice);
                          }}
                        >
                          <ChevronRight size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className={styles.emptyCell}>
                      No invoices found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {!isTableLoading && pagination.lastPage > 1 && (
            <div className={styles.paginationBar}>
              <button
                type="button"
                disabled={pagination.currentPage <= 1}
                onClick={() => fetchInvoices(pagination.currentPage - 1)}
              >
                Previous
              </button>

              <span>
                Page {pagination.currentPage} of {pagination.lastPage}
              </span>

              <button
                type="button"
                disabled={pagination.currentPage >= pagination.lastPage}
                onClick={() => fetchInvoices(pagination.currentPage + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
      {showEditModal && (
        <div className={styles.modalOverlay} onClick={handleCloseEditModal}>
          <div
            className={styles.editInvoiceModal}
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className={styles.editModalTitle}>EDIT INVOICE DETAILS</h4>

            {editErrors.invoiceId && (
              <p className={styles.formError}>{editErrors.invoiceId}</p>
            )}

            {editErrors.submit && (
              <p className={styles.formError}>{editErrors.submit}</p>
            )}

            <div className={styles.editFormGrid}>
              <label className={styles.editField}>
                <span>CAR COLOR</span>
                <input
                  type="text"
                  placeholder="e.g. Black"
                  value={carColor}
                  onChange={(e) => {
                    setCarColor(e.target.value);
                    setEditErrors((prev) => ({ ...prev, carColor: "" }));
                  }}
                />
                {editErrors.carColor && (
                  <small className={styles.fieldError}>
                    {editErrors.carColor}
                  </small>
                )}
              </label>

              <label className={styles.editField}>
                <span>PLATE #</span>
                <input
                  type="text"
                  placeholder="e.g. ABC 123"
                  value={plateNo}
                  onChange={(e) => {
                    setPlateNo(e.target.value);
                    setEditErrors((prev) => ({ ...prev, plateNo: "" }));
                  }}
                />
                {editErrors.plateNo && (
                  <small className={styles.fieldError}>
                    {editErrors.plateNo}
                  </small>
                )}
              </label>
            </div>

            <div className={styles.discountBlock}>
              <span className={styles.discountLabel}>DISCOUNT</span>

              <div className={styles.discountRow}>
                <div className={styles.discountToggle}>
                  <button
                    type="button"
                    className={`${styles.discountTypeBtn} ${
                      discountType === "PERCENTAGE"
                        ? styles.discountTypeActive
                        : ""
                    }`}
                    onClick={() => setDiscountType("PERCENTAGE")}
                  >
                    %
                  </button>

                  <button
                    type="button"
                    className={`${styles.discountTypeBtn} ${
                      discountType === "FIXED" ? styles.discountTypeActive : ""
                    }`}
                    onClick={() => setDiscountType("FIXED")}
                  >
                    $
                  </button>
                </div>

                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  className={styles.discountInput}
                  value={discountValue}
                  onKeyDown={(e) => {
                    if (["-", "+", "e", "E", "."].includes(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onPaste={(e) => {
                    const pastedValue = e.clipboardData.getData("text");

                    if (!/^\d{1,2}$/.test(pastedValue)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const value = e.target.value;

                    if (value === "") {
                      setDiscountValue("");
                      setEditErrors((prev) => ({ ...prev, discountValue: "" }));
                      return;
                    }

                    if (!/^\d{1,2}$/.test(value)) {
                      return;
                    }

                    setDiscountValue(value);
                    setEditErrors((prev) => ({ ...prev, discountValue: "" }));
                  }}
                />
              </div>

              {editErrors.discountValue && (
                <small className={styles.fieldError}>
                  {editErrors.discountValue}
                </small>
              )}
            </div>

            <div className={styles.editActionRow}>
              <button
                type="button"
                className={styles.saveInvoiceBtn}
                onClick={handleSaveInvoiceDetails}
                disabled={savingInvoice}
              >
                {savingInvoice ? "Saving..." : "Save"}
              </button>

              <button
                type="button"
                className={styles.cancelInvoiceBtn}
                onClick={handleCloseEditModal}
                disabled={savingInvoice}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteModalInfo?.isOpen && (
        <ConfirmModal
          open={deleteModalInfo.isOpen}
          title="Delete Invoice?"
          message={`Are you sure you want to delete invoice #${deleteModalInfo.invoiceCode}? This action cannot be undone.`}
          onConfirm={confirmDeleteInvoice}
          onCancel={handleCancelDeleteInvoice}
        />
      )}
    </>
  );
}

export default function Invoices() {
  const location = useLocation();
  const stateTab = (location.state as { tab?: Tab } | null)?.tab;

  const [activeTab, setActiveTab] = useState<Tab>(
    stateTab && TABS.includes(stateTab) ? stateTab : "All Invoices",
  );

  const renderTab = () => {
    switch (activeTab) {
      case "All Invoices":
        return <AllInvoices />;

      case "Quotes":
        return <Quotes />;

      case "Shift Report":
        return <ShiftReport />;

      case "Brand Settings":
        return <BrandSettings />;

      default:
        return null;
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.headerCard}>
        <h1 className={styles.title}>Invoices and Quotes</h1>

        <div className={styles.tabBar}>
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`${styles.tab} ${
                activeTab === tab ? styles.tabActive : ""
              }`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.content}>{renderTab()}</div>
    </div>
  );
}
