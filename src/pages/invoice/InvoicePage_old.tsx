import {
  Check,
  CreditCard,
  Loader2,
  Pencil,
  Printer,
  Trash2,
  Package,
} from "lucide-react";
import styles from "./invoice.module.css";
import { useEffect, useRef, useState } from "react";
import { apiCallWithToken } from "../../axios/apiCall";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { formatDate } from "../../utils/date";
import html2pdf from "html2pdf.js";
import { toast } from "sonner";
import { getFirstErrorMessage } from "../../utils/helper";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import ConfirmModal from "../../components/modal/ConfirmationModal";

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

const INVOICE_DUE_TEXT = "On Receipt";

type BrandItem = {
  id: number | null;
  brand_name: string;
  className: string;
  brand_logo: string;
  status: number | null;
  brand_details: {
    business_address: string;
    company_phone: string;
    company_email: string;
    website: string;
    gst_reg_no: string;
    header_message: string;
    footer_message: string;
  };
};

const emptyBrand: BrandItem = {
  id: null,
  brand_name: "",
  className: "",
  brand_logo: "",
  status: null,
  brand_details: {
    business_address: "",
    company_phone: "",
    company_email: "",
    website: "",
    gst_reg_no: "",
    header_message: "",
    footer_message: "",
  },
};

type InvoiceNoteProps = {
  title: string;
  brandId: number | null;
};

const InvoiceNote = ({ title, brandId }: InvoiceNoteProps) => {
  return (
    <div
      className={`${styles.invoiceHeaderTitle} ${brandId === 2 ? styles.red : styles.blue}`}
    >
      {title}
    </div>
  );
};

const getBrandClassName = (brandName?: string) => {
  return String(brandName || "")
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
};

const getAssetUrl = (path?: string) => {
  if (!path) return "/logo.png";

  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }

  return `${BASE_URL}/${path}`.replace(/([^:]\/)\/+/g, "$1");
};

const formatCurrency = (amount?: number | string) => {
  const value = Number(amount || 0);

  if (Number.isNaN(value)) {
    return "$0.00";
  }

  return `$${value.toFixed(2)}`;
};

const SubTotalColor: Record<number, string> = {
  1: "#d21443",
  2: "#d21443",
  3: "#E8621F",
};

export default function InvoicePage() {
  const navigate = useNavigate();
  const { invoiceId } = useParams();
  const [searchParams] = useSearchParams();

  const shouldPrint = searchParams.get("print") === "true";

  const invoiceRef = useRef<HTMLDivElement>(null);
  const hasAutoPrintedRef = useRef(false);

  const [invoiceDetails, setInvoiceDetails] = useState<any>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<BrandItem>(emptyBrand);

  const [editingNotes, setEditingNotes] = useState(false);
  const [notes, setNotes] = useState("");
  const [savedNotes, setSavedNotes] = useState("");
  const hasChanges = notes !== savedNotes;

  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isMarking, setIsMarking] = useState(false);

  const [showEditPackages, setShowEditPackages] = useState(false);
  const [isSavingPackages, setIsSavingPackages] = useState(false);

  const [discount, setDiscount] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE",
  );
  const [carColor, setCarColor] = useState("");
  const [plateNumber, setPlateNumber] = useState("");

  const invoicePackages =
    invoiceDetails?.invoice_packages ||
    invoiceDetails?.appointment?.appointment_packages ||
    [];

  const [deleteModalInfo, setDeleteModalInfo] = useState<any>(null);

  const subtotal = invoicePackages.reduce((sum: number, item: any) => {
    const qty = Number(item?.invoice_package_qty ?? item?.qty ?? 1);
    const cost = Number(item?.invoice_package_cost ?? item?.pck_cost ?? 0);
    const total = Number(item?.total ?? qty * cost);

    return sum + (Number.isNaN(total) ? 0 : total);
  }, 0);

  const fetchBrands = async () => {
    try {
      const res = await apiCallWithToken({
        url: "/invoice-settings",
      });

      if (!res.success) return;

      const allBrands =
        res.data?.map((brand: any) => ({
          ...brand,
          className: getBrandClassName(brand.brand_name),
        })) || [];

      setBrands(allBrands);

      if (allBrands.length > 0) {
        setSelectedBrand(allBrands[0]);
      }
    } catch (error) {
      console.error("Failed to fetch invoice settings", error);
    }
  };

  const fetchInvoiceDetails = async () => {
    if (!invoiceId) return;

    setLoadingInvoice(true);

    try {
      const res = await apiCallWithToken({
        url: `/appointments/invoice/${invoiceId}`,
      });

      if (!res.success) return;

      const responseData = res.data?.data || res.data;

      setInvoiceDetails(responseData);
      setSavedNotes(responseData?.comment || "");
      setNotes(responseData?.comment || "");
    } catch (error) {
      console.error("Failed to fetch invoice details", error);
    } finally {
      setLoadingInvoice(false);
    }
  };

  const saveInternalNote = async () => {
    try {
      const res = await apiCallWithToken({
        url: "/appointments/update-invoice-comment",
        method: "POST",
        data: {
          invoice_id: invoiceDetails.invoice_id,
          comment: notes,
        },
      });
      toast.success(res.message);
      setSavedNotes(notes);
      setNotes(notes);
      setEditingNotes(false);
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);
      toast.error(msg);
    }
  };

  useEffect(() => {
    fetchBrands();
  }, []);

  useEffect(() => {
    fetchInvoiceDetails();
  }, [invoiceId]);

  useEffect(() => {
    if (!invoiceDetails || brands.length === 0) return;

    const invoiceBrandId =
      invoiceDetails?.appointment?.mast_invoice_brand_id ||
      invoiceDetails?.appointment?.invoice_brand?.id ||
      invoiceDetails?.mast_invoice_brand_id;

    if (!invoiceBrandId) return;

    const matchedBrand = brands.find(
      (brand) => Number(brand.id) === Number(invoiceBrandId),
    );

    if (matchedBrand) {
      setSelectedBrand(matchedBrand);
    }
  }, [invoiceDetails, brands]);

  const handleChangeBrand = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const brand = brands.find((b) => b.id === Number(e.target.value));

    if (brand) {
      setSelectedBrand(brand);
    }
  };

  const resetEditForm = () => {
    setDiscount("");
    setDiscountType("PERCENTAGE");
    setCarColor("");
    setPlateNumber("");
  };

  const openEditForm = () => {
    setCarColor(invoiceDetails?.car_color || "");
    setPlateNumber(invoiceDetails?.car_plate_no || "");

    const discountPercentage = Number(
      invoiceDetails?.discount_pecentage ||
        invoiceDetails?.discount_percentage ||
        invoiceDetails?.discount_percent ||
        0,
    );

    const discountAmount = Number(invoiceDetails?.discount_amount || 0);

    if (discountPercentage > 0) {
      setDiscountType("PERCENTAGE");
      setDiscount(String(discountPercentage));
    } else if (discountAmount > 0) {
      setDiscountType("FIXED");
      setDiscount(String(discountAmount));
    } else {
      setDiscountType("PERCENTAGE");
      setDiscount("");
    }

    setIsEditing(true);
  };

  const handleToggleEdit = () => {
    if (isEditing) {
      resetEditForm();
      setIsEditing(false);
      return;
    }

    openEditForm();
  };

  const handleDiscountChange = (_value: string) => {
    let value = _value.replace(/[^\d.]/g, "");

    // Keep only the first decimal point
    const parts = value.split(".");
    value = parts[0];
    if (parts.length > 1) {
      value += "." + parts.slice(1).join("");
    }

    let [whole = "", decimal = ""] = value.split(".");

    // Remove leading zeros except for 0.xx
    if (whole.length > 1) {
      whole = whole.replace(/^0+/, "") || "0";
    }

    if (discountType === "PERCENTAGE") {
      whole = whole.slice(0, 2);
    } else {
      whole = whole.slice(0, 4);
    }

    decimal = decimal.slice(0, 2);

    const formatted = value.includes(".") ? `${whole}.${decimal}` : whole;

    setDiscount(formatted);
  };

  const validateEditInvoice = () => {
    const discountNumber = Number(discount);

    if (!invoiceDetails?.invoice_id) {
      toast.error("Invoice ID is missing");
      return false;
    }

    if (!carColor.trim()) {
      toast.error("Car color is required");
      return false;
    }

    if (!plateNumber.trim()) {
      toast.error("Plate number is required");
      return false;
    }

    if (discount === "") {
      toast.error("Discount value is required");
      return false;
    }

    if (Number.isNaN(discountNumber)) {
      toast.error("Discount value must be a valid number");
      return false;
    }

    // if (Number(discountNumber) < 0 || Number(discountNumber) > 99) {
    //   toast.error("Discount value must be between 0 and 99");
    //   return false;
    // }

    return true;
  };

  const handleEditInvoice = async () => {
    if (!validateEditInvoice()) return;

    try {
      setIsSubmitting(true);

      const res = await apiCallWithToken({
        url: "/appointments/update-invoice",
        method: "POST",
        data: {
          invoice_id: Number(invoiceDetails?.invoice_id),
          discount_type: discountType,
          discount_value: Number(discount),
          car_color: carColor.trim(),
          car_plate_no: plateNumber.trim(),
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update invoice");
        return;
      }

      toast.success(res.message || "Appointment invoice updated successfully");

      resetEditForm();
      setIsEditing(false);

      fetchInvoiceDetails();
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);
      toast.error(msg || "Something went wrong while updating invoice");
    } finally {
      setIsSubmitting(false);
    }
  };

  const clickDeleteInvoice = () => {
    setDeleteModalInfo({
      isOpen: true,
      invoiceId: invoiceDetails?.invoice_id,
      invoiceCode: invoiceDetails?.invoice_code,
    });
  };

  const handleDeleteInvoice = async () => {
    if (!invoiceDetails?.invoice_id) {
      toast.error("Invoice ID is missing");
      return;
    }

    try {
      setIsDeleting(true);

      const res = await apiCallWithToken({
        url: `/appointments/delete-invoice/${invoiceDetails.invoice_id}`,
        method: "DELETE",
      });

      if (!res.success) {
        toast.error(res.message || "Failed to delete invoice");
        return;
      }

      toast.success(res.message || "Invoice deleted successfully");
      navigate("/invoices");
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);
      toast.error(msg || "Something went wrong while deleting invoice");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMarkInvoicePaid = async () => {
    if (!invoiceDetails?.invoice_id) {
      toast.error("Invoice ID is missing");
      return;
    }

    try {
      setIsMarking(true);

      const res = await apiCallWithToken({
        url: `/appointments/update-invoice-status`,
        method: "POST",
        data: {
          invoice_id: invoiceDetails?.invoice_id,
          is_paid: invoiceDetails?.is_paid == 0 ? 1 : 0,
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to mark invoice paid");
        return;
      }
      fetchInvoiceDetails();
      toast.success(res.message || "Invoice marked paid successfully");
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);
      toast.error(msg || "Something went wrong while marking paid invoice");
    } finally {
      setIsMarking(false);
    }
  };

  const handleCancelDeleteInvoice = () => {
    setDeleteModalInfo(null);
  };

  const handlePrint = async () => {
    if (!invoiceRef.current) return;

    const worker = html2pdf()
      .from(invoiceRef.current)
      .set({
        margin: 10,
        filename: `invoice-${invoiceDetails?.invoice_code || invoiceId}.pdf`,
        image: { type: "jpeg", quality: 1 },
        html2canvas: {
          scale: 2,
          useCORS: true,
        },
        jsPDF: {
          unit: "mm",
          format: "a4",
          orientation: "portrait",
        },
      });

    const pdf = await worker.outputPdf("blob");

    const url = URL.createObjectURL(pdf);
    const printWindow = window.open(url, "_blank");

    if (printWindow) {
      printWindow.onload = () => {
        printWindow.focus();
        printWindow.print();
      };
    } else {
      // window.print();
      handlePrint(); // recursive call in case window not found
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        handlePrint();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (
      !shouldPrint ||
      loadingInvoice ||
      !invoiceDetails ||
      hasAutoPrintedRef.current
    ) {
      return;
    }

    hasAutoPrintedRef.current = true;

    handlePrint();

    // no need
    // const waitForImages = async () => {
    //   const images = Array.from(document.images);

    //   await Promise.all(
    //     images.map((img) => {
    //       if (img.complete) return Promise.resolve();

    //       return new Promise<void>((resolve) => {
    //         img.onload = () => resolve();
    //         img.onerror = () => resolve();
    //       });
    //     }),
    //   );
    // };

    // const triggerPrint = async () => {
    //   await document.fonts.ready;
    //   await waitForImages();

    //   window.setTimeout(() => {
    //     window.focus();

    //     window.setTimeout(() => {
    //       window.print();
    //       // console.log('^^^^^^^^^^^', invoiceRef.current?.innerHTML);
    //       // handlePrint()
    //     }, 500);
    //   }, 700);
    // };

    // triggerPrint();

    return () => {};
  }, [shouldPrint, loadingInvoice, invoiceDetails]);

  const brandClassName =
    selectedBrand.className && styles[selectedBrand.className]
      ? styles[selectedBrand.className]
      : "";

  const handleOpenEditPackages = () => {
    setShowEditPackages(true);
  };

  const handleCloseEditPackages = () => {
    setShowEditPackages(false);
  };

  const handleSavePackages = async () => {
    try {
      setIsSavingPackages(true);

      // Your API call here

      setShowEditPackages(false);
    } catch (error) {
      console.error("Failed to save packages", error);
    } finally {
      setIsSavingPackages(false);
    }
  };

  function InvoiceSkeleton() {
    return (
      <div className={styles.preview}>
        <div className={styles.invoice}>
          <div className={styles.topBorder} />

          <div className={styles.invoiceHeader}>
            <div className={styles.company}>
              <Skeleton width={140} height={55} />
              <Skeleton width={220} />
              <Skeleton width={180} />
              <Skeleton width={200} />
              <Skeleton width={160} />
            </div>

            <div className={styles.invoiceMeta}>
              <Skeleton width={160} height={40} />
              <Skeleton width={90} />

              <div style={{ marginTop: 20 }}>
                <Skeleton width={260} height={90} />
              </div>
            </div>
          </div>

          <div className={styles.cards}>
            <div className={styles.infoCard}>
              <Skeleton width={80} />
              <Skeleton width={180} height={24} />
              <Skeleton width={130} />
              <Skeleton width={210} />
            </div>

            <div className={styles.infoCard}>
              <Skeleton width={80} />
              <Skeleton width={190} height={24} />
              <Skeleton width={160} />
            </div>
          </div>

          <div className={styles.itemsTableWrapper}>
            <Skeleton height={45} />
            <Skeleton height={42} count={3} style={{ marginTop: 8 }} />
          </div>

          <div className={styles.summarySection}>
            <div />

            <div className={styles.summary}>
              <Skeleton height={24} count={4} style={{ marginBottom: 10 }} />
            </div>
          </div>

          <div className={styles.footer}>
            <Skeleton width={220} />
            <Skeleton width={360} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.headerBar}>
        <div className={styles.headerLeft}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => navigate(-1)}
          >
            ‹
          </button>

          <div>
            <h2>Invoice #{invoiceDetails?.invoice_code || "—"}</h2>
            <span>{invoiceDetails?.customer?.customer_name || "—"}</span>
          </div>
        </div>

        <div className={styles.headerRight}>
          <span className={styles.warningBadge}>⚠ No Work Order</span>

          <div className={styles.brandSelect}>
            <label>BRAND</label>

            <select
              value={selectedBrand.id || ""}
              onChange={handleChangeBrand}
              disabled={brands.length === 0}
            >
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id || ""}>
                  {brand.brand_name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className={styles.actionBtn}
            onClick={handleOpenEditPackages}
            disabled={isSavingPackages || isDeleting}
          >
            <Package size={14} />
            <span>Edit Packages</span>
          </button>

          <button
            type="button"
            className={styles.actionBtn}
            onClick={handleToggleEdit}
            disabled={isSubmitting || isDeleting}
          >
            <Pencil size={14} />
            <span>Edit Details</span>
          </button>

          <button
            type="button"
            className={styles.actionBtn}
            onClick={handlePrint}
            disabled={!invoiceDetails}
          >
            <Printer size={14} />
            <span>Print</span>
          </button>

          <button
            type="button"
            className={styles.deleteBtn}
            onClick={clickDeleteInvoice}
            disabled={isSubmitting || isDeleting}
          >
            {isDeleting ? <Loader2 size={14} /> : <Trash2 size={14} />}
            <span>{isDeleting ? "Deleting" : "Delete"}</span>
          </button>

          <button
            type="button"
            className={
              styles.successBtn +
              " " +
              (invoiceDetails?.is_paid == 0 ? styles.unPaid : styles.paid)
            }
            onClick={handleMarkInvoicePaid}
            disabled={isMarking}
          >
            {isMarking ? (
              <Loader2 size={14} />
            ) : invoiceDetails?.is_paid == 1 ? (
              <Check size={14} />
            ) : (
              <CreditCard size={14} />
            )}
            <span>{invoiceDetails?.is_paid == 1 ? "Paid" : "Mark Paid"}</span>
          </button>
        </div>
      </div>

      {isEditing && (
        <div className={styles.editCard}>
          <h3 className={styles.sectionTitle}>EDIT INVOICE DETAILS</h3>

          <div className={styles.grid}>
            <div>
              <label className={styles.label}>CAR COLOR</label>
              <input
                type="text"
                placeholder="e.g. Black"
                className={styles.input}
                value={carColor}
                onChange={(e) => setCarColor(e.target.value)}
              />
            </div>

            <div>
              <label className={styles.label}>PLATE #</label>
              <input
                type="text"
                placeholder="e.g. ABC 123"
                className={styles.input}
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
              />
            </div>
          </div>

          {/* <div className={styles.discountSection}>
            <label className={styles.label}>DISCOUNT</label>

            <div className={styles.discountRow}>
              <div className={styles.discountSwitch}>
                <button
                  type="button"
                  className={`${styles.typeBtn} ${
                    discountType === "PERCENTAGE"
                      ? styles.typeBtnActive
                      : ""
                  }`}
                  onClick={() => setDiscountType("PERCENTAGE")}
                >
                  %
                </button>

                <button
                  type="button"
                  className={`${styles.typeBtn} ${
                    discountType === "FIXED" ? styles.typeBtnActive : ""
                  }`}
                  onClick={() => setDiscountType("FIXED")}
                >
                  $
                </button>
              </div>

              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                className={styles.discountInput}
                value={discount}
                onKeyDown={(e) => {
                  if (["-", "+", "e", "E"].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                onChange={(e) => handleDiscountChange(e.target.value)}
              />
            </div>
          </div> */}

          {/* New */}
          <div className={styles.summaryRow}>
            <label className={styles.label}>Discount</label>

            <div className={styles.discountPanel}>
              <div className={styles.discountSwitch}>
                <button
                  type="button"
                  className={`${styles.typeBtn} ${
                    discountType === "PERCENTAGE" ? styles.typeBtnActive : ""
                  }`}
                  onClick={() => setDiscountType("PERCENTAGE")}
                >
                  %
                </button>

                <button
                  type="button"
                  className={`${styles.typeBtn} ${
                    discountType === "FIXED" ? styles.typeBtnActive : ""
                  }`}
                  onClick={() => setDiscountType("FIXED")}
                >
                  $
                </button>
              </div>

              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                className={styles.discountInput}
                value={discount}
                onKeyDown={(e) => {
                  if (["-", "+", "e", "E"].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                onChange={(e) => handleDiscountChange(e.target.value)}
              />
            </div>
          </div>

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.saveBtn}
              onClick={handleEditInvoice}
              disabled={isSubmitting}
            >
              {isSubmitting && <Loader2 size={14} />}
              {isSubmitting ? "Saving" : "Save"}
            </button>

            <button
              type="button"
              className={styles.cancelBtn}
              onClick={() => {
                resetEditForm();
                setIsEditing(false);
              }}
              disabled={isSubmitting}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loadingInvoice && !invoiceDetails ? (
        <InvoiceSkeleton />
      ) : (
        <div className={`${styles.preview} ${brandClassName}`}>
          <div className={styles.invoiceOuter}>
            <div ref={invoiceRef} className={styles.invoice}>
              <div className={styles.topBorder} />
              <div className={`${styles.invoiceHeader} flex-column`}>
                {selectedBrand?.brand_details?.header_message &&
                  selectedBrand.id !== 2 && (
                    <InvoiceNote
                      title={selectedBrand?.brand_details?.header_message || ""}
                      brandId={selectedBrand.id}
                    />
                  )}
                <div className="d-flex justify-content-between">
                  <div className={styles.company}>
                    <img
                      src={getAssetUrl(selectedBrand.brand_logo)}
                      className={styles.logo}
                      alt={selectedBrand.brand_name || "Brand logo"}
                    />

                    <p>
                      {selectedBrand.brand_details?.business_address || "—"}
                    </p>
                    <p>
                      Phone: {selectedBrand.brand_details?.company_phone || "—"}
                    </p>
                    <p>{selectedBrand.brand_details?.company_email || "—"}</p>
                    <p>{selectedBrand.brand_details?.website || "—"}</p>
                  </div>

                  <div className={styles.invoiceMeta}>
                    <h1>INVOICE</h1>
                    <p>Tax Invoice</p>

                    <table>
                      <tbody>
                        <tr>
                          <td>INVOICE #</td>
                          <td>{invoiceDetails?.invoice_code || "—"}</td>
                        </tr>

                        <tr>
                          <td>DATE</td>
                          <td>
                            {invoiceDetails?.invoice_date
                              ? formatDate(
                                  invoiceDetails.invoice_date,
                                  "MMMM DD, YYYY",
                                )
                              : "—"}
                          </td>
                        </tr>

                        <tr>
                          <td>DUE</td>
                          <td>{INVOICE_DUE_TEXT}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              <div className={styles.invoiceNote}>
                {selectedBrand?.brand_details?.header_message &&
                  selectedBrand.id === 2 && (
                    <InvoiceNote
                      title={selectedBrand?.brand_details?.header_message || ""}
                      brandId={selectedBrand.id}
                    />
                  )}
              </div>
              <div className={styles.cards}>
                <div className={styles.infoCard}>
                  <span>BILL TO</span>

                  <h3>{invoiceDetails?.customer?.customer_name || "—"}</h3>
                  <p>{invoiceDetails?.customer?.customer_phone || "—"}</p>
                  <p>{invoiceDetails?.customer?.customer_email || "—"}</p>
                </div>

                <div className={styles.infoCard}>
                  <span>VEHICLE</span>

                  <h3>
                    {invoiceDetails?.appointment?.appt_car_year}{" "}
                    {invoiceDetails?.appointment?.make?.make_name || ""}{" "}
                    {invoiceDetails?.appointment?.make_model?.model_name || ""}
                  </h3>

                  <p>
                    {invoiceDetails?.car_color || ""}
                    {invoiceDetails?.car_plate_no && " · "}
                    {invoiceDetails?.car_plate_no &&
                      `Plate ${invoiceDetails?.car_plate_no}`}
                  </p>
                </div>
              </div>
              <div className={styles.itemsTableWrapper}>
                <div className="table-responsive">
                  <table className={styles.itemsTable}>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Description</th>
                        <th>Qty</th>
                        <th>Unit Price</th>
                        <th>Total</th>
                      </tr>
                    </thead>

                    <tbody>
                      {/* Normal Packages */}
                      {invoicePackages.map((item: any, index: number) => {
                        const qty = Number(
                          item?.invoice_package_qty ?? item?.qty ?? 1,
                        );

                        const cost = Number(
                          item?.invoice_package_cost ?? item?.pck_cost ?? 0,
                        );

                        const total = Number(item?.total ?? qty * cost);

                        return (
                          <tr
                            key={`package-${item?.invoice_package_id}-${index}`}
                          >
                            <td>{String(index + 1).padStart(2, "0")}</td>

                            <td>
                              {item?.invoice_package_name ||
                                item?.pck_name ||
                                "—"}
                            </td>

                            <td>{qty}</td>

                            <td>{formatCurrency(cost)}</td>

                            <td>
                              <strong>{formatCurrency(total)}</strong>
                            </td>
                          </tr>
                        );
                      })}

                      {/* Upgrade Packages */}
                      {invoiceDetails?.upgrade_packages?.map(
                        (upgrade: any, index: number) => {
                          const qty = Number(upgrade?.invoice_package_qty ?? 1);

                          const cost = Number(upgrade?.pricing_tier_price ?? 0);

                          const total = Number(upgrade?.total ?? qty * cost);

                          const packageIndex =
                            invoicePackages.length + index + 1;

                          return (
                            <tr
                              key={`upgrade-${upgrade?.pricing_tier_id}-${index}`}
                            >
                              <td>{String(packageIndex).padStart(2, "0")}</td>

                              <td>
                                Package Upgrade For{" "}
                                {upgrade?.pricing_tier_name || "—"}
                              </td>

                              <td>{qty}</td>

                              <td>{formatCurrency(cost)}</td>

                              <td>
                                <strong>{formatCurrency(total)}</strong>
                              </td>
                            </tr>
                          );
                        },
                      )}

                      {/* No Packages */}
                      {invoicePackages.length === 0 &&
                        (!invoiceDetails?.upgrade_packages ||
                          invoiceDetails.upgrade_packages.length === 0) && (
                          <tr>
                            <td colSpan={5}>No packages found.</td>
                          </tr>
                        )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className={styles.summarySection}>
                <div />

                <div className={styles.summary}>
                  <div>
                    <span>Subtotal</span>
                    <span>
                      {formatCurrency(
                        invoiceDetails?.invoice_packages_sum_total,
                      )}
                    </span>
                  </div>

                  <div>
                    <span>Discount</span>
                    <span>
                      -{formatCurrency(invoiceDetails?.discount_amount)}
                    </span>
                  </div>

                  <div>
                    <span>GST ({invoiceDetails?.gst_percent || 0}%)</span>
                    <span>{formatCurrency(invoiceDetails?.gst_amount)}</span>
                  </div>

                  <div className={styles.totalRow}>
                    <strong>Total</strong>
                    <strong
                      style={{ color: SubTotalColor[selectedBrand?.id ?? 1] }}
                    >
                      {formatCurrency(invoiceDetails?.gross_total)}
                    </strong>
                  </div>
                </div>
              </div>
              <div className={styles.footer}>
                <div>
                  <strong>GST Reg #</strong>{" "}
                  {selectedBrand.brand_details?.gst_reg_no || "—"}
                </div>

                <div>
                  {/* Thank you for choosing {selectedBrand.brand_name || "us"} — we
                  appreciate your business! */}
                  {selectedBrand.brand_details?.footer_message ||
                    `Thank you for choosing ${selectedBrand.brand_name || "us"} — we
                  appreciate your business!`}
                </div>
              </div>
            </div>
            {/* Internal Note */}
            <div
              className={
                "cards" + " " + styles.invoice + " " + styles.notesCard
              }
            >
              <div className={styles.notesHeader}>
                <div className={styles.notesTitle}>
                  <span className={styles.noteDot} />
                  <span>INTERNAL NOTES</span>
                </div>

                <div className={styles.notesActions}>
                  <small>Not printed on invoice</small>

                  {!editingNotes && (
                    <button
                      type="button"
                      className={styles.editBtn}
                      onClick={() => setEditingNotes(true)}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </div>
              </div>

              {editingNotes ? (
                <>
                  <textarea
                    className={styles.notesTextarea}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                  />

                  <div className={styles.notesFooter}>
                    {hasChanges ? (
                      <div className={styles.noteBtns}>
                        <button
                          className={styles.saveBtn}
                          onClick={saveInternalNote}
                        >
                          Save Note
                        </button>
                        <button
                          className={styles.discardBtn}
                          onClick={() => {
                            setNotes(savedNotes);
                            setEditingNotes(false);
                          }}
                        >
                          Discard
                        </button>
                      </div>
                    ) : (
                      <button
                        className={styles.doneBtn}
                        onClick={() => setEditingNotes(false)}
                      >
                        Done
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className={styles.notesText}>
                  {savedNotes || "No internal notes added."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {deleteModalInfo?.isOpen && (
        <ConfirmModal
          open={deleteModalInfo.isOpen}
          title="Delete Invoice?"
          message={`Are you sure you want to delete invoice #${deleteModalInfo.invoiceCode}? This action cannot be undone.`}
          onConfirm={handleDeleteInvoice}
          onCancel={handleCancelDeleteInvoice}
        />
      )}

      {showEditPackages && (
        <div className={styles.modalOverlay} onClick={handleCloseEditPackages}>
          <div
            className={styles.reminderModal}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className={styles.reminderModalHeader}>
              <div>
                <h4>Edit Packages</h4>

                <div className={styles.reminderModalHeaderContent}>
                  <span>Sandra Pierce · 2020 Mazda CX-9</span>

                  <strong>Car Detailing</strong>
                </div>
              </div>

              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={handleCloseEditPackages}
                disabled={isSavingPackages}
              >
                ×
              </button>
            </div>

            {/* Base Packages */}
            <div className={styles.modalFieldBlock}>
              <label>BASE PACKAGES</label>

              <div className={styles.packageInput}>
                <span className={styles.packageTag}>
                  <span>●</span>
                  Executive Detail
                  <button type="button" disabled={isSavingPackages}>
                    ×
                  </button>
                </span>
              </div>
            </div>

            {/* Add-on Packages */}
            <div className={styles.modalFieldBlock}>
              <label>ADD-ON PACKAGES</label>

              <select
                className={styles.packageSelect}
                disabled={isSavingPackages}
              >
                <option value="">Select add-ons...</option>

                <option value="1">Interior Cleaning</option>

                <option value="2">Exterior Wash</option>

                <option value="3">Ceramic Coating</option>
              </select>
            </div>

            {/* Custom Package */}
            <div className={styles.modalFieldBlock}>
              <div className={styles.customPackageHeader}>
                <label>CUSTOM PACKAGE</label>

                <button
                  type="button"
                  className={styles.addLineBtn}
                  disabled={isSavingPackages}
                >
                  + Add line
                </button>
              </div>

              <p className={styles.noCustomPackage}>
                No custom line items. Click "Add line" to add one.
              </p>
            </div>

            {/* Price Summary */}
            <div className={styles.modalFieldBlock}>
              <div className={styles.priceSummary}>
                <h4>UPDATED PRICE SUMMARY</h4>

                <div className={styles.priceRow}>
                  <span>Executive Detail</span>
                  <span>$279.00</span>
                </div>

                <div className={styles.priceDivider} />

                <div className={styles.priceRow}>
                  <span>Subtotal</span>
                  <span>$279.00</span>
                </div>

                <div className={styles.priceRow}>
                  <span>Discount</span>
                  <span>−$20.00</span>
                </div>

                <div className={styles.priceRow}>
                  <strong>Total</strong>
                  <strong>$259.00</strong>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className={styles.reminderModalFooter}>
              <p>
                Discount settings are unchanged. Changes apply immediately to
                the invoice.
              </p>

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={handleCloseEditPackages}
                  disabled={isSavingPackages}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className={styles.modalSendBtn}
                  onClick={handleSavePackages}
                  disabled={isSavingPackages}
                >
                  {isSavingPackages ? "Saving..." : "Save Packages"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
