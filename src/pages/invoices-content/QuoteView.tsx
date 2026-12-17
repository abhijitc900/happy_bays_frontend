import { FileText, Loader2, Pencil, Printer, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import html2pdf from "html2pdf.js";
import { toast } from "sonner";

import styles from "../invoice/invoice.module.css"; // same CSS as InvoicePage
import { apiCallWithToken } from "../../axios/apiCall";
import { formatDate } from "../../utils/date";
import { getFirstErrorMessage } from "../../utils/helper";
import PageLoader from "../../components/loader/PageLoader";
import ConfirmModal from "../../components/modal/ConfirmationModal";

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

const getBrandClassName = (brandName?: string) =>
  String(brandName || "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");

const getAssetUrl = (path?: string) => {
  if (!path) return "/logo.png";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${BASE_URL}/${path}`.replace(/([^:]\/)\/+/g, "$1");
};

const formatCurrency = (amount?: number | string) => {
  const value = Number(amount || 0);
  return Number.isNaN(value) ? "$0.00" : `$${value.toFixed(2)}`;
};

const SubTotalColor: Record<number, string> = {
  1: "#d21443",
  2: "#d21443",
  3: "#E8621F",
};

const InvoiceNote = ({
  title,
  brandId,
}: {
  title: string;
  brandId: number | null;
}) => (
  <div
    className={`${styles.invoiceHeaderTitle} ${brandId === 2 ? styles.red : styles.blue}`}
  >
    {title}
  </div>
);

export default function QuoteView() {
  const navigate = useNavigate();
  const { id } = useParams();
  const quoteRef = useRef<HTMLDivElement>(null);

  const [quote, setQuote] = useState<any>(null);
  const [brands, setBrands] = useState<any[]>([]);
  const [brand, setBrand] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [vehicleMakes, setVehicleMakes] = useState<any[]>([]);

  const goBack = () => navigate("/invoices", { state: { tab: "Quotes" } });

  /* ----------------------------- LOAD QUOTE + BRANDS ----------------------------- */

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);

        const [quoteRes, brandRes, vehicleRes] = await Promise.all([
          apiCallWithToken({ url: `/quotes/${id}` }),
          apiCallWithToken({ url: "/invoice-settings" }),
          apiCallWithToken({ url: "/vehicle-lists" }),
        ]);
        if (vehicleRes.success) {
          setVehicleMakes(vehicleRes.data || []);
        }

        if (!quoteRes.success) {
          toast.error(quoteRes.message || "Failed to load quote");
          return;
        }

        const q = quoteRes.data;

        const allBrands: any[] = (
          (brandRes.success ? brandRes.data : []) || []
        ).map((b: any) => ({
          ...b,
          className: getBrandClassName(b.brand_name),
        }));

        const matched = allBrands.find(
          (b) => Number(b.id) === Number(q.mast_invoice_brand_id),
        );

        // fall back to the brand object inside the quote if settings don't match
        const picked = matched ?? {
          ...q.brand,
          className: getBrandClassName(q.brand?.brand_name),
          brand_details: {},
        };

        if (!cancelled) {
          setQuote(q);
          setBrands(allBrands);
          setBrand(picked);
        }
      } catch (error) {
        toast.error(getFirstErrorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);
  // const makeName =
  //   vehicleMakes.find((make) => Number(make.make_id) === Number(quote?.make_id))
  //     ?.make_name || "";
const makeName = quote?.make?.make_name ?? "";
const modelName = quote?.make_model?.model_name ?? "";
  /* ----------------------------------- BRAND ----------------------------------- */

  // same behaviour as InvoicePage: changes the brand shown on the document
  const handleChangeBrand = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const picked = brands.find((b) => Number(b.id) === Number(e.target.value));
    if (picked) setBrand(picked);
  };

  /* ------------------------------- PRINT / PDF --------------------------------- */

  const getPdfOptions = () => ({
    margin: 10,
    filename: `quote-${quote?.quote_number || id}.pdf`,
    image: { type: "jpeg" as const, quality: 1 },
    html2canvas: { scale: 2, useCORS: true },
    jsPDF: {
      unit: "mm" as const,
      format: "a4",
      orientation: "portrait" as const,
    },
  });

  // const handlePrint = async () => {
  //   if (!quoteRef.current) return;

  //   try {
  //     const pdf = await html2pdf()
  //       .from(quoteRef.current)
  //       .set(getPdfOptions())
  //       .outputPdf("blob");

  //     const url = URL.createObjectURL(pdf);
  //     const printWindow = window.open(url, "_blank");

  //     if (printWindow) {
  //       printWindow.onload = () => {
  //         printWindow.focus();
  //         printWindow.print();
  //         setTimeout(() => URL.revokeObjectURL(url), 5000);
  //       };
  //     } else {
  //       toast.error(
  //         "Unable to open print window. Please allow pop-ups and try again.",
  //       );
  //       URL.revokeObjectURL(url);
  //     }
  //   } catch {
  //     toast.error("Failed to generate quote PDF");
  //   }
  // };
  const handlePrint = () => {
    const oldTitle = document.title;
    document.title = `quote-${quote?.quote_number || id}`;

    window.addEventListener("afterprint", () => (document.title = oldTitle), {
      once: true,
    });

    window.print();
  };

  const handleDownloadPdf = async () => {
    if (!quoteRef.current) return;

    try {
      await html2pdf().from(quoteRef.current).set(getPdfOptions()).save();
    } catch {
      toast.error("Failed to download quote PDF");
    }
  };

  /* ---------------------------------- DELETE ----------------------------------- */

  const handleDeleteQuote = async () => {
    try {
      setIsDeleting(true);

      const res = await apiCallWithToken({
        url: `/quotes/${id}`,
        method: "DELETE",
      });

      if (!res.success) {
        toast.error(res.message || "Failed to delete quote");
        return;
      }

      toast.success(res.message || "Quote deleted successfully");
      goBack();
    } catch (error) {
      toast.error(getFirstErrorMessage(error) || "Failed to delete quote");
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  /* ---------------------------------- RENDER ----------------------------------- */

  const brandClassName =
    brand?.className && styles[brand.className] ? styles[brand.className] : "";

  const items: any[] = quote?.items ?? [];
  const details = brand?.brand_details ?? {};

  // The quote API only returns the id in `created_by`; show a name once the backend sends one
  const createdByName = [quote?.employee?.emp_lname, quote?.employee?.emp_fname]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={styles.page}>
      <PageLoader loading={loading} />

      {/* Header */}
      <div className={styles.headerBar}>
        <div className={styles.headerLeft}>
          <button type="button" className={styles.iconBtn} onClick={goBack}>
            ‹
          </button>

          <div>
            <h2>Quote {quote?.quote_number || "—"}</h2>
            <span>{quote?.customer_name || "—"}</span>
          </div>
        </div>

        <div className={styles.headerRight}>
          {createdByName && (
            <span style={{ fontSize: 12, color: "#94a3b8" }}>
              Created by{" "}
              <strong style={{ color: "#334155" }}>{createdByName}</strong>
            </span>
          )}

          <div className={styles.brandSelect}>
            {/* <label>BRAND</label> */}

            <select
              value={brand?.id || ""}
              onChange={handleChangeBrand}
              disabled={!quote || brands.length === 0}
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id || ""}>
                  {b.brand_name}
                </option>
              ))}
            </select>
          </div>

          {/* Edit */}
          <button
            type="button"
            className={styles.actionBtn}
            onClick={() => navigate(`/quotes/${id}/edit`)}
            disabled={!quote || isDeleting}
          >
            <Pencil size={14} />
            <span>Edit</span>
          </button>

          {/* Print */}
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handlePrint}
            disabled={!quote}
          >
            <Printer size={14} />
            <span>Print</span>
          </button>

          {/* PDF */}
          {/* <button
            type="button"
            className={styles.actionBtn}
            onClick={handleDownloadPdf}
            disabled={!quote}
          >
            <FileText size={14} />
            <span>PDF</span>
          </button> */}
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handlePrint}
            disabled={!quote}
          >
            <FileText size={14} />
            <span>PDF</span>
          </button>

          {/* Delete */}
          <button
            type="button"
            className={styles.deleteBtn}
            onClick={() => setShowDeleteModal(true)}
            disabled={!quote || isDeleting}
          >
            {isDeleting ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Trash2 size={14} />
            )}
            {/* <span>{isDeleting ? "Deleting" : "Delete"}</span> */}
          </button>
        </div>
      </div>

      {/* Quote document */}
      {quote && brand && (
        <div className={`${styles.preview} ${brandClassName}`}>
          <div className={styles.invoiceOuter}>
            <div id="print-area" ref={quoteRef} className={styles.invoice}>
              <div className={styles.topBorder} />

              <div className={`${styles.invoiceHeader} flex-column`}>
                {/* {details.header_message && brand.id !== 2 && (
                  <InvoiceNote
                    title={details.header_message}
                    brandId={brand.id}
                  />
                )} */}

                <div className="d-flex justify-content-between">
                  <div className={styles.company}>
                    <img
                      src={getAssetUrl(brand.brand_logo)}
                      className={styles.logo}
                      alt={brand.brand_name || "Brand logo"}
                    />
                    <p>{details.business_address || "—"}</p>
                    <p>
                      Phone: {details.company_phone || "—"}{" "}
                      {details.company_email ? "." : null}{" "}
                      {details.company_email || "—"}
                    </p>
                    <p></p>
                    <p>{details.website || "—"}</p>
                  </div>

                  {/* <h1>QUOTE</h1>
                    <p>Estimate</p> */}

                  {/* <table>
                      <tbody>
                        <tr>
                          <td>QUOTE #</td>
                          <td>{quote.quote_number || "—"}</td>
                        </tr>
                        <tr>
                          <td>DATE</td>
                          <td>
                            {quote.quote_date
                              ? formatDate(quote.quote_date, "MMMM DD, YYYY")
                              : "—"}
                          </td>
                        </tr>
                      </tbody>
                    </table> */}
                  <div className={styles.invoiceMeta}>
                    <h1>QUOTE</h1>

                    <p>Estimate</p>
                    <p className={styles.datedesc}>
                      <span>QUOTE #</span> {quote.quote_number || "—"}
                    </p>
                    <p className={styles.datedesc}>
                      <span>DATE</span>{" "}
                      {quote.quote_date
                        ? formatDate(quote.quote_date, "MMMM DD, YYYY")
                        : "—"}
                    </p>
                  </div>
                </div>
              </div>

              {/* <div className={styles.invoiceNote}>
                {details.header_message && brand.id === 2 && (
                  <InvoiceNote
                    title={details.header_message}
                    brandId={brand.id}
                  />
                )}
              </div> */}

              {/* Customer / Vehicle */}
              <div className={styles.cards}>
                <div className={styles.infoCard}>
                  <span>PREPARED FOR</span>
                  <h3>{quote.customer_name || "—"}</h3>
                  <p>{quote.customer_phone || "—"}</p>
                  {/* <p>{quote.customer_email || "—"}</p> */}
                </div>

                <div className={styles.infoCard}>
                  <span>VEHICLE</span>
                  <h3>
  {quote.vehicle_year && makeName && modelName
    ? `${quote.vehicle_year} ${makeName} ${modelName}`
    : "Vehicle details to be confirmed"}
</h3>
                  <p>
                    {quote.license_plate ? `${quote.license_plate}` : ""}
                  </p>
                </div>
              </div>

              {/* Items */}
              <div className={styles.itemsTableWrapper}>
                <div className="table-responsive">
                  <table className={styles.itemsTable}>
                    <thead>
                      <tr>
                        {/* <th>#</th> */}
                        <th>Description</th>
                        {/* <th>Qty</th>
                        <th>Unit Price</th> */}
                        <th
                          style={{ textAlign: "right", paddingRight: "12px" }}
                        >
                          Amount
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {items.length > 0 ? (
                        items.map((item, index) => (
                          <tr key={item.id ?? index}>
                            {/* <td>{String(index + 1).padStart(2, "0")}</td> */}
                            <td
                              style={{
                                borderBottom: "none",
                              }}
                            >
                              {item.package_name || "—"}
                            </td>
                            {/* <td>{item.quantity}</td>
                            <td>{formatCurrency(item.unit_price)}</td> */}
                            <td
                              style={{
                                borderBottom: "none",
                              }}
                            >
                              <strong>{formatCurrency(item.line_total)}</strong>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5}>{}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Summary */}
              <div className={styles.summarySection}>
                <div />
                <div className={styles.summary}>
                  <div>
                    <span>Subtotal</span>
                    <span>{formatCurrency(quote.subtotal)}</span>
                  </div>
                  <div>
                    <span>Discount</span>
                    <span>-{formatCurrency(quote.discount_amount)}</span>
                  </div>
                  <div>
                    <span>GST ({Number(quote.gst_percent) || 0}%)</span>
                    <span>{formatCurrency(quote.gst_amount)}</span>
                  </div>
                  <div className={styles.totalRow}>
                    <strong>Total</strong>
                    <strong style={{ color: SubTotalColor[brand.id ?? 1] }}>
                      {formatCurrency(quote.total)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Footer */}
              {/* <div className={styles.footer}>
                <div>
                  <strong>GST Reg #</strong> {details.gst_reg_no || "—"}
                </div>
                <div>
                  {details.footer_message ||
                    `Thank you for choosing ${brand.brand_name || "us"} — we appreciate your business!`}
                </div>
              </div> */}
              <div className={styles.footer}>
                {details.quote_footer_message && (
                  <div style={{ marginTop: 8, whiteSpace: "pre-line" }}>
                    {details.quote_footer_message}
                  </div>
                )}
              </div>
            </div>

            {/* Quote notes (read-only) */}
            {/* {quote.notes && (
              <div
                className={"cards " + styles.invoice + " " + styles.notesCard}
              >
                <div className={styles.notesHeader}>
                  <div className={styles.notesTitle}>
                    <span className={styles.noteDot} />
                    <span>NOTES</span>
                  </div>
                </div>
                <p className={styles.notesText}>{quote.notes}</p>
              </div>
            )} */}
          </div>
        </div>
      )}

      {/* Delete modal */}
      {showDeleteModal && (
        <ConfirmModal
          open={showDeleteModal}
          title="Delete Quote?"
          message={`Are you sure you want to delete quote ${quote?.quote_number}? This action cannot be undone.`}
          onConfirm={handleDeleteQuote}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </div>
  );
}
