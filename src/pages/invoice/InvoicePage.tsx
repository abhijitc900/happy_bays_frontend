import {
  Check,
  CreditCard,
  Loader2,
  Pencil,
  Printer,
  Trash2,
  Package,
  X,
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
import { useAppointmentOptions } from "../../hooks/useAppointmentOptions";
import PackageSelector from "../appointment/PackageSelector";
import AddOnPackageSelector from "../appointment/AddOnPackageSelector";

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
      className={`${styles.invoiceHeaderTitle} ${
        brandId === 2 ? styles.red : styles.blue
      }`}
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

  /* -------------------------------------------------------------------------- */
  /*                                  STATE                                     */
  /* -------------------------------------------------------------------------- */

  const [invoiceDetails, setInvoiceDetails] = useState<any>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<BrandItem>(emptyBrand);

  const [editingNotes, setEditingNotes] = useState(false);
  const [notes, setNotes] = useState("");
  const [savedNotes, setSavedNotes] = useState("");

  const [isEditing, setIsEditing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isMarking, setIsMarking] = useState(false);

  /* Edit Packages Modal */
  const [showEditPackages, setShowEditPackages] = useState(false);
  const [isSavingPackages, setIsSavingPackages] = useState(false);
  const [editPackageDetails, setEditPackageDetails] = useState<any>(null);

  const [selectedBasePackageIds, setSelectedBasePackageIds] = useState<
    number[]
  >([]);

  const [selectedAddonPackageIds, setSelectedAddonPackageIds] = useState<
    number[]
  >([]);

  const [customPackages, setCustomPackages] = useState<
    {
      package_name: string;
      package_price: number;
    }[]
  >([]);

  /* Edit Invoice */
  const [discount, setDiscount] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE",
  );

  const [carColor, setCarColor] = useState("");
  const [plateNumber, setPlateNumber] = useState("");
const [invoiceDate, setInvoiceDate] = useState("");

  const [deleteModalInfo, setDeleteModalInfo] = useState<any>(null);

  const hasChanges = notes !== savedNotes;

  /* -------------------------------------------------------------------------- */
  /*                            PACKAGE HELPERS                                 */
  /* -------------------------------------------------------------------------- */

  const getPackageId = (pkg: any): number | null => {
    const id =
      pkg?.package_id ?? pkg?.mast_package_id ?? pkg?.id ?? pkg?.package?.id;

    const numericId = Number(id);

    return Number.isFinite(numericId) && numericId > 0 ? numericId : null;
  };

  const getSelectedPackageIds = (packages: any[] = []): number[] => {
    return packages.map(getPackageId).filter((id): id is number => id !== null);
  };

  const getPackagePrice = (pkg: any): number => {
    const price = Number(
      pkg?.package_price ??
        pkg?.price ??
        pkg?.package_cost ??
        pkg?.pck_cost ??
        pkg?.cost ??
        pkg?.pricing_tier_price ??
        0,
    );

    return Number.isFinite(price) ? price : 0;
  };

  const getPackageName = (pkg: any): string => {
    return (
      pkg?.package_name ??
      pkg?.pck_name ??
      pkg?.name ??
      pkg?.label ??
      pkg?.package?.package_name ??
      "—"
    );
  };

  const flattenPackageOptions = (packages: any[] = []): any[] => {
    const result: any[] = [];

    const walk = (items: any[]) => {
      items.forEach((item: any) => {
        if (!item) return;

        const packageId = getPackageId(item);

        if (packageId !== null) {
          result.push(item);
        }

        if (Array.isArray(item.children)) {
          walk(item.children);
        }

        if (Array.isArray(item.packages)) {
          walk(item.packages);
        }

        if (Array.isArray(item.options)) {
          walk(item.options);
        }

        if (Array.isArray(item.items)) {
          walk(item.items);
        }
      });
    };

    walk(packages);

    const unique = new Map<number, any>();

    result.forEach((pkg) => {
      const id = getPackageId(pkg);

      if (id !== null) {
        unique.set(id, pkg);
      }
    });

    return Array.from(unique.values());
  };

  /* -------------------------------------------------------------------------- */
  /*                         APPOINTMENT PACKAGE DATA                           */
  /* -------------------------------------------------------------------------- */

  const appointmentData = invoiceDetails?.appointment;

  const packageServiceId = Number(
    appointmentData?.appt_service_id ??
      appointmentData?.service_id ??
      appointmentData?.service?.service_id ??
      appointmentData?.service?.id ??
      invoiceDetails?.service_id ??
      invoiceDetails?.service?.service_id ??
      invoiceDetails?.service?.id ??
      0,
  );

  const packageMakeId =
    Number(
      appointmentData?.appt_make_id ??
        appointmentData?.make_id ??
        appointmentData?.make?.make_id ??
        appointmentData?.make?.id ??
        invoiceDetails?.appt_make_id ??
        invoiceDetails?.make_id ??
        invoiceDetails?.make?.make_id ??
        invoiceDetails?.make?.id ??
        0,
    ) || null;

  /*
   * Same hook source/order as appointment page.
   */
  const { basePackages = [], addonPackages = [] } = useAppointmentOptions(
    packageMakeId,
    packageServiceId > 0 ? packageServiceId : 0,
  );

  /* -------------------------------------------------------------------------- */
  /*                      CURRENT INVOICE PACKAGE DATA                         */
  /* -------------------------------------------------------------------------- */

  const invoicePackages =
    invoiceDetails?.invoice_packages ||
    invoiceDetails?.appointment?.appointment_packages ||
    [];

  const subtotal = invoicePackages.reduce((sum: number, item: any) => {
    const qty = Number(item?.invoice_package_qty ?? item?.qty ?? 1);

    const cost = Number(item?.invoice_package_cost ?? item?.pck_cost ?? 0);

    const total = Number(item?.total ?? qty * cost);

    return sum + (Number.isNaN(total) ? 0 : total);
  }, 0);

  /* -------------------------------------------------------------------------- */
  /*                    SELECTED PACKAGE PRICE CALCULATION                     */
  /* -------------------------------------------------------------------------- */

  /* -------------------------------------------------------------------------- */
  /*                    SELECTED PACKAGE PRICE CALCULATION                     */
  /* -------------------------------------------------------------------------- */

  const selectedBasePackages = flattenPackageOptions(basePackages).filter(
    (pkg) => {
      const id = getPackageId(pkg);

      return id !== null && selectedBasePackageIds.includes(id);
    },
  );

  const selectedAddonPackages = flattenPackageOptions(addonPackages).filter(
    (pkg) => {
      const id = getPackageId(pkg);

      return id !== null && selectedAddonPackageIds.includes(id);
    },
  );

  /*
   * Every upgrade package belongs to a base package through:
   *
   * upgrade_packages.invoice_package_id
   *              ↓
   * base package invoice_package_id
   *
   * Therefore, when a base package is removed, its upgrade
   * package is automatically removed from the calculation.
   */
  const selectedBasePackageIdSet = new Set(
    selectedBasePackageIds.map((id) => Number(id)),
  );

  const upgradePackages = (editPackageDetails?.upgrade_packages || []).filter(
    (upgrade: any) => {
      const invoicePackageId = Number(upgrade?.invoice_package_id);

      return (
        Number.isFinite(invoicePackageId) &&
        selectedBasePackageIdSet.has(invoicePackageId)
      );
    },
  );

  const baseTotal = selectedBasePackages.reduce(
    (sum: number, pkg: any) => sum + getPackagePrice(pkg),
    0,
  );

  const addonTotal = selectedAddonPackages.reduce(
    (sum: number, pkg: any) => sum + getPackagePrice(pkg),
    0,
  );

  const customTotal = customPackages.reduce(
    (sum, pkg) => sum + Number(pkg.package_price || 0),
    0,
  );

  const upgradeTotal = upgradePackages.reduce(
    (sum: number, pkg: any) =>
      sum + Number(pkg?.total ?? pkg?.pricing_tier_price ?? 0),
    0,
  );

  const packageSubtotal = baseTotal + addonTotal + customTotal + upgradeTotal;

  const originalDiscountPercentage = Number(
    editPackageDetails?.discount_pecentage ??
      editPackageDetails?.discount_percentage ??
      0,
  );

  const originalDiscountAmount = Number(
    editPackageDetails?.discount_amount ?? 0,
  );

  const calculatedDiscount =
    originalDiscountPercentage > 0
      ? (packageSubtotal * originalDiscountPercentage) / 100
      : originalDiscountAmount;

  const gstPercent = Number(editPackageDetails?.gst_percent ?? 0);

  const taxableAmount = Math.max(packageSubtotal - calculatedDiscount, 0);

  const calculatedGst = (taxableAmount * gstPercent) / 100;

  const calculatedGrossTotal = taxableAmount + calculatedGst;

  /* -------------------------------------------------------------------------- */
  /*                           CUSTOM PACKAGE HANDLERS                          */
  /* -------------------------------------------------------------------------- */

  const handleAddCustomPackage = () => {
    setCustomPackages((prev) => [
      ...prev,
      {
        package_name: "",
        package_price: 0,
      },
    ]);
  };

  const handleRemoveCustomPackage = (index: number) => {
    setCustomPackages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCustomPackageChange = (
    index: number,
    field: "package_name" | "package_price",
    value: string | number,
  ) => {
    setCustomPackages((prev) =>
      prev.map((item, i) => {
        if (i !== index) {
          return item;
        }

        if (field === "package_price") {
          const numericValue = Number(value);

          return {
            ...item,
            package_price:
              Number.isFinite(numericValue) && numericValue >= 0
                ? numericValue
                : 0,
          };
        }

        return {
          ...item,
          package_name: String(value),
        };
      }),
    );
  };

  /* -------------------------------------------------------------------------- */
  /*                         OPEN EDIT PACKAGES                                 */
  /* -------------------------------------------------------------------------- */

  const handleOpenEditPackages = async () => {
    const realInvoiceId = invoiceDetails?.invoice_id;

    if (!realInvoiceId) {
      toast.error("Invoice ID is missing");
      return;
    }

    try {
      setIsSavingPackages(true);

      const res = await apiCallWithToken({
        url: `/appointments/invoice-details/${realInvoiceId}`,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to fetch invoice details");
        return;
      }

      const data = res.data?.data || res.data;

      setEditPackageDetails(data);

      /*
       * IMPORTANT:
       * These IDs come from invoice-details API.
       */
      setSelectedBasePackageIds(
        (data?.base_packages || [])
          .map((pkg: any) => Number(pkg?.invoice_package_id))
          .filter((id: number) => id > 0),
      );

      setSelectedAddonPackageIds(
        (data?.addon_packages || [])
          .map((pkg: any) => Number(pkg?.invoice_package_id))
          .filter((id: number) => id > 0),
      );

      setCustomPackages(
        (data?.custom_packages || []).map((pkg: any) => ({
          package_name: pkg?.invoice_package_name || "",
          package_price: Number(pkg?.invoice_package_cost) || 0,
        })),
      );

      setShowEditPackages(true);
    } catch (error) {
      console.error("Failed to fetch invoice details:", error);

      toast.error("Failed to fetch invoice details");
    } finally {
      setIsSavingPackages(false);
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                     DO NOT OVERWRITE MODAL SELECTIONS                     */
  /* -------------------------------------------------------------------------- */

  /*
   * NOTE:
   *
   * There is intentionally NO useEffect here which sets
   * selectedBasePackageIds / selectedAddonPackageIds
   * from invoiceDetails.
   *
   * The old code had duplicate effects doing that.
   *
   * When Edit Packages is clicked, the values are loaded
   * directly from:
   *
   * /appointments/invoice-details/{invoice_id}
   *
   * and must remain untouched.
   */

  /* -------------------------------------------------------------------------- */
  /*                              FETCH BRANDS                                  */
  /* -------------------------------------------------------------------------- */

  const fetchBrands = async () => {
    try {
      const res = await apiCallWithToken({
        url: "/invoice-settings",
      });

      if (!res.success) {
        return;
      }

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

  /* -------------------------------------------------------------------------- */
  /*                          FETCH INVOICE                                     */
  /* -------------------------------------------------------------------------- */

  const fetchInvoiceDetails = async () => {
    if (!invoiceId) {
      return;
    }

    setLoadingInvoice(true);

    try {
      const res = await apiCallWithToken({
        url: `/appointments/invoice/${invoiceId}`,
      });

      if (!res.success) {
        return;
      }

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

  const mainInvoiceUpgradePackages = (
    invoiceDetails?.upgrade_packages || []
  ).filter((upgrade: any) => {
    const basePackageIds = new Set(
      invoicePackages
        .map((pkg: any) => Number(pkg?.invoice_package_id))
        .filter((id: number) => id > 0),
    );

    return basePackageIds.has(Number(upgrade?.invoice_package_id));
  });
  /* -------------------------------------------------------------------------- */
  /*                             INTERNAL NOTE                                  */
  /* -------------------------------------------------------------------------- */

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

      if (!res.success) {
        toast.error(res.message || "Failed to save note");
        return;
      }

      toast.success(res.message || "Internal note saved");

      setSavedNotes(notes);
      setNotes(notes);
      setEditingNotes(false);
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);

      toast.error(msg || "Failed to save note");
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                              USE EFFECTS                                   */
  /* -------------------------------------------------------------------------- */

  useEffect(() => {
    fetchBrands();
  }, []);

  useEffect(() => {
    fetchInvoiceDetails();
  }, [invoiceId]);

  useEffect(() => {
    if (!invoiceDetails || brands.length === 0) {
      return;
    }

    const invoiceBrandId =
      invoiceDetails?.appointment?.mast_invoice_brand_id ||
      invoiceDetails?.appointment?.invoice_brand?.id ||
      invoiceDetails?.mast_invoice_brand_id;

    if (!invoiceBrandId) {
      return;
    }

    const matchedBrand = brands.find(
      (brand) => Number(brand.id) === Number(invoiceBrandId),
    );

    if (matchedBrand) {
      setSelectedBrand(matchedBrand);
    }
  }, [invoiceDetails, brands]);

  /* -------------------------------------------------------------------------- */
  /*                              BRAND                                         */
  /* -------------------------------------------------------------------------- */

  const handleChangeBrand = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const brand = brands.find((b) => b.id === Number(e.target.value));

    if (brand) {
      setSelectedBrand(brand);
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                           EDIT INVOICE                                     */
  /* -------------------------------------------------------------------------- */

  const resetEditForm = () => {
    setDiscount("");
    setDiscountType("PERCENTAGE");
    setCarColor("");
    setPlateNumber("");
    setInvoiceDate("");
  };

  const openEditForm = () => {
    setCarColor(invoiceDetails?.car_color || "");
setInvoiceDate(invoiceDetails?.invoice_date?.slice(0, 10) || "");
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

  const handleDiscountChange = (inputValue: string) => {
    let value = inputValue.replace(/[^\d.]/g, "");

    const parts = value.split(".");

    value = parts[0];

    if (parts.length > 1) {
      value += "." + parts.slice(1).join("");
    }

    let [whole = "", decimal = ""] = value.split(".");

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

    // if (!carColor.trim()) {
    //   toast.error("Car color is required");
    //   return false;
    // }

    // if (!plateNumber.trim()) {
    //   toast.error("Plate number is required");
    //   return false;
    // }

    // if (discount === "") {
    //   toast.error("Discount value is required");
    //   return false;
    // }

    // if (Number.isNaN(discountNumber)) {
    //   toast.error("Discount value must be a valid number");
    //   return false;
    // }

    return true;
  };

  const handleEditInvoice = async () => {
    if (!validateEditInvoice()) {
      return;
    }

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
           invoice_date: invoiceDate,
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update invoice");
        return;
      }

      toast.success(res.message || "Appointment invoice updated successfully");

      resetEditForm();
      setIsEditing(false);

      await fetchInvoiceDetails();
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);

      toast.error(msg || "Something went wrong while updating invoice");
    } finally {
      setIsSubmitting(false);
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                              DELETE                                        */
  /* -------------------------------------------------------------------------- */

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

  const handleCancelDeleteInvoice = () => {
    setDeleteModalInfo(null);
  };

  /* -------------------------------------------------------------------------- */
  /*                            MARK PAID                                       */
  /* -------------------------------------------------------------------------- */

  const handleMarkInvoicePaid = async () => {
    if (!invoiceDetails?.invoice_id) {
      toast.error("Invoice ID is missing");
      return;
    }

    try {
      setIsMarking(true);

      const res = await apiCallWithToken({
        url: "/appointments/update-invoice-status",
        method: "POST",
        data: {
          invoice_id: invoiceDetails.invoice_id,
          is_paid: invoiceDetails?.is_paid == 0 ? 1 : 0,
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to mark invoice paid");
        return;
      }

      await fetchInvoiceDetails();

      toast.success(res.message || "Invoice marked paid successfully");
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);

      toast.error(msg || "Something went wrong while marking paid invoice");
    } finally {
      setIsMarking(false);
    }
  };

  /* -------------------------------------------------------------------------- */
  /*                               PRINT                                        */
  /* -------------------------------------------------------------------------- */

  // const handlePrint = async () => {
  //   if (!invoiceRef.current) {
  //     return;
  //   }

  //   try {
  //     const worker = html2pdf()
  //       .from(invoiceRef.current)
  //       .set({
  //         margin: 10,
  //         filename: `invoice-${invoiceDetails?.invoice_code || invoiceId}.pdf`,
  //         image: {
  //           type: "jpeg",
  //           quality: 1,
  //         },
  //         html2canvas: {
  //           scale: 2,
  //           useCORS: true,
  //         },
  //         jsPDF: {
  //           unit: "mm",
  //           format: "a4",
  //           orientation: "portrait",
  //         },
  //       });

  //     const pdf = await worker.outputPdf("blob");

  //     const url = URL.createObjectURL(pdf);

  //     const printWindow = window.open(url, "_blank");

  //     if (printWindow) {
  //       printWindow.onload = () => {
  //         printWindow.focus();
  //         printWindow.print();

  //         setTimeout(() => {
  //           URL.revokeObjectURL(url);
  //         }, 5000);
  //       };
  //     } else {
  //       /*
  //        * Do NOT call handlePrint() here.
  //        * That would cause infinite recursion.
  //        */
  //       toast.error(
  //         "Unable to open print window. Please allow pop-ups and try again.",
  //       );

  //       URL.revokeObjectURL(url);
  //     }
  //   } catch (error) {
  //     console.error("Failed to print invoice:", error);

  //     toast.error("Failed to generate invoice PDF");
  //   }
  // };
const handlePrint = () => {
  window.print();
};
  /* -------------------------------------------------------------------------- */
  /*                        CTRL + P / CMD + P                                  */
  /* -------------------------------------------------------------------------- */

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        handlePrint();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [invoiceDetails, invoiceId]);

  /* -------------------------------------------------------------------------- */
  /*                            AUTO PRINT                                      */
  /* -------------------------------------------------------------------------- */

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

    const timer = window.setTimeout(() => {
      handlePrint();
    }, 500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [shouldPrint, loadingInvoice, invoiceDetails]);

  /* -------------------------------------------------------------------------- */
  /*                         EDIT PACKAGE MODAL                                 */
  /* -------------------------------------------------------------------------- */

  const handleCloseEditPackages = () => {
    if (isSavingPackages) {
      return;
    }

    setShowEditPackages(false);
  };

  const handleSavePackages = async () => {
    const realInvoiceId = invoiceDetails?.invoice_id;

    if (!realInvoiceId) {
      toast.error("Invoice ID is missing");
      return;
    }

    try {
      setIsSavingPackages(true);

      /**
       * Only send selected master package IDs.
       */
      const base_packages = selectedBasePackageIds
        .filter((id) => Number(id) > 0)
        .map((id) => ({
          mast_package_id: Number(id),
        }));

      const addon_packages = selectedAddonPackageIds
        .filter((id) => Number(id) > 0)
        .map((id) => ({
          mast_package_id: Number(id),
        }));

      /**
       * Custom package rules:
       *
       * 1. package_name is required to send the row.
       * 2. package_price can be 0.
       * 3. Empty-name rows are NOT sent.
       */
      const custom_packages = customPackages
        .filter((item) => item.package_name.trim() !== "")
        .map((item) => ({
          package_name: item.package_name.trim(),
          package_price: Number(item.package_price) || 0,
        }));

      const payload = {
        invoice_id: Number(realInvoiceId),
        base_packages,
        addon_packages,
        custom_packages,
      };

      console.log("Update invoice packages payload:", payload);

      const res = await apiCallWithToken({
        url: "/appointments/update-invoice-packages",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update invoice packages");
        return;
      }

      toast.success(res.message || "Invoice packages updated successfully");

      setShowEditPackages(false);

      /**
       * Refresh the invoice after saving so the main invoice
       * immediately displays the updated packages/totals.
       */
      await fetchInvoiceDetails();
    } catch (error: any) {
      console.error("Failed to save invoice packages:", error);

      const msg = getFirstErrorMessage(error);

      toast.error(
        msg || "Something went wrong while updating invoice packages",
      );
    } finally {
      setIsSavingPackages(false);
    }
  };
  /* -------------------------------------------------------------------------- */
  /*                              SKELETON                                      */
  /* -------------------------------------------------------------------------- */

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

              <div
                style={{
                  marginTop: 20,
                }}
              >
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

            <Skeleton
              height={42}
              count={3}
              style={{
                marginTop: 8,
              }}
            />
          </div>

          <div className={styles.summarySection}>
            <div />

            <div className={styles.summary}>
              <Skeleton
                height={24}
                count={4}
                style={{
                  marginBottom: 10,
                }}
              />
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

  /* -------------------------------------------------------------------------- */
  /*                           BRAND CLASS                                      */
  /* -------------------------------------------------------------------------- */

  const brandClassName =
    selectedBrand.className && styles[selectedBrand.className]
      ? styles[selectedBrand.className]
      : "";

  /* -------------------------------------------------------------------------- */
  /*                                RETURN                                      */
  /* -------------------------------------------------------------------------- */

  return (
    <div className={styles.page}>
      {/* ====================================================================== */}
      {/* HEADER                                                                 */}
      {/* ====================================================================== */}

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

          {/* Edit Packages */}
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handleOpenEditPackages}
            disabled={isSavingPackages || isDeleting}
          >
            {isSavingPackages ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Package size={14} />
            )}

            <span>{isSavingPackages ? "Loading..." : "Edit Packages"}</span>
          </button>

          {/* Edit Details */}
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handleToggleEdit}
            disabled={isSubmitting || isDeleting}
          >
            <Pencil size={14} />
            <span>Edit Details</span>
          </button>

          {/* Print */}
          <button
            type="button"
            className={styles.actionBtn}
            onClick={handlePrint}
            disabled={!invoiceDetails}
          >
            <Printer size={14} />
            <span>Print</span>
          </button>

          {/* Delete */}
          <button
            type="button"
            className={styles.deleteBtn}
            onClick={clickDeleteInvoice}
            disabled={isSubmitting || isDeleting}
          >
            {isDeleting ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Trash2 size={14} />
            )}

            <span>{isDeleting ? "Deleting" : "Delete"}</span>
          </button>

          {/* Mark Paid */}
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
              <Loader2 size={14} className="spin" />
            ) : invoiceDetails?.is_paid == 1 ? (
              <Check size={14} />
            ) : (
              <CreditCard size={14} />
            )}

            <span>{invoiceDetails?.is_paid == 1 ? "Paid" : "Mark Paid"}</span>
          </button>
        </div>
      </div>

      {/* ====================================================================== */}
      {/* EDIT INVOICE DETAILS                                                   */}
      {/* ====================================================================== */}

      {isEditing && (
        <div className={styles.editCard}>
          <h3 className={styles.sectionTitle}>EDIT INVOICE DETAILS</h3>
<div style={{ maxWidth: 240, marginBottom: 12 }}>
  <label className={styles.label}>INVOICE DATE</label>

  <input
    type="date"
    className={styles.input}
    value={invoiceDate}
    onChange={(e) => setInvoiceDate(e.target.value)}
  />
</div>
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
              {isSubmitting && <Loader2 size={14} className="spin" />}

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

      {/* ====================================================================== */}
      {/* INVOICE                                                                */}
      {/* ====================================================================== */}

      {loadingInvoice && !invoiceDetails ? (
        <InvoiceSkeleton />
      ) : (
        <div className={`${styles.preview} ${brandClassName}`}>
          <div className={styles.invoiceOuter}>
            <div  id="print-area" ref={invoiceRef} className={styles.invoice}>
              <div className={styles.topBorder} />

              {/* Invoice Header */}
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
                    <p className={styles.datedesc}>
                      <span>INVOICE #</span>{" "}
                      {invoiceDetails?.invoice_code || "—"}
                    </p>
                    <p className={styles.datedesc}>
                      <span>DATE</span>{" "}
                      {invoiceDetails?.invoice_date
                        ? formatDate(
                            invoiceDetails.invoice_date,
                            "MMMM DD, YYYY",
                          )
                        : "—"}
                    </p>
                    <p className={styles.datedesc}>
                      <span>DUE</span> {INVOICE_DUE_TEXT}
                    </p>
                  </div>
                </div>
              </div>

              {/* Invoice Header Note */}
              <div className={styles.invoiceNote}>
                {selectedBrand?.brand_details?.header_message &&
                  selectedBrand.id === 2 && (
                    <InvoiceNote
                      title={selectedBrand?.brand_details?.header_message || ""}
                      brandId={selectedBrand.id}
                    />
                  )}
              </div>

              {/* Customer / Vehicle */}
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
                    {invoiceDetails?.appointment?.appt_car_year || ""}{" "}
                    {invoiceDetails?.appointment?.make?.make_name || ""}{" "}
                    {invoiceDetails?.appointment?.make_model?.model_name || ""}
                  </h3>

                  <p>
                    {invoiceDetails?.car_color || ""}

                    {invoiceDetails?.car_plate_no && " · "}

                    {invoiceDetails?.car_plate_no &&
                      `${invoiceDetails.car_plate_no}`}
                  </p>
                </div>
              </div>

              {/* Invoice Packages */}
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
                      {mainInvoiceUpgradePackages.map(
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
                        mainInvoiceUpgradePackages.length === 0 && (
                          <tr>
                            <td colSpan={5}>No packages found.</td>
                          </tr>
                        )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Invoice Summary */}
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
                    <span>
                      GST ({invoiceDetails?.gst_percent || 0}
                      %)
                    </span>

                    <span>{formatCurrency(invoiceDetails?.gst_amount)}</span>
                  </div>

                  <div className={styles.totalRow}>
                    <strong>Total</strong>

                    <strong
                      style={{
                        color: SubTotalColor[selectedBrand?.id ?? 1],
                      }}
                    >
                      {formatCurrency(invoiceDetails?.gross_total)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className={styles["invoice-footer"]}>
  <div className={styles["footer-gst"]}>
    <strong>GST Reg #</strong>{" "}
    {selectedBrand.brand_details?.gst_reg_no || "—"}
  </div>

  <div className={styles["footer-message"]}>
    {selectedBrand.brand_details?.footer_message ||
      `Thank you for choosing ${
        selectedBrand.brand_name || "us"
      } — we appreciate your business!`}
  </div>
</div>
            </div>

            {/* ================================================================ */}
            {/* INTERNAL NOTES                                                    */}
            {/* ================================================================ */}

            <div className={"cards " + styles.invoice + " " + styles.notesCard}>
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
                          type="button"
                          className={styles.saveBtn}
                          onClick={saveInternalNote}
                        >
                          Save Note
                        </button>

                        <button
                          type="button"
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
                        type="button"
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

      {/* ====================================================================== */}
      {/* DELETE MODAL                                                           */}
      {/* ====================================================================== */}

      {deleteModalInfo?.isOpen && (
        <ConfirmModal
          open={deleteModalInfo.isOpen}
          title="Delete Invoice?"
          message={`Are you sure you want to delete invoice #${deleteModalInfo.invoiceCode}? This action cannot be undone.`}
          onConfirm={handleDeleteInvoice}
          onCancel={handleCancelDeleteInvoice}
        />
      )}

      {/* ====================================================================== */}
      {/* EDIT PACKAGES MODAL                                                    */}
      {/* ====================================================================== */}

      {showEditPackages && (
        <div className={styles.modalOverlay} onClick={handleCloseEditPackages}>
          <div
            className={styles.reminderModal}
            onClick={(e) => e.stopPropagation()}
          >
            {/* ================================================================ */}
            {/* MODAL HEADER                                                       */}
            {/* ================================================================ */}

            <div className={styles.reminderModalHeader}>
              <div>
                <h4>Edit Packages</h4>

                <div className={styles.reminderModalHeaderContent}>
                  <span>
                    {editPackageDetails?.customer?.customer_name ||
                      invoiceDetails?.customer?.customer_name ||
                      "—"}
                    {" · "}
                    {invoiceDetails?.appointment?.appt_car_year || ""}{" "}
                    {invoiceDetails?.appointment?.make?.make_name || ""}{" "}
                    {invoiceDetails?.appointment?.make_model?.model_name || ""}
                  </span>

                  <strong>
                    {editPackageDetails?.service?.service_name ||
                      invoiceDetails?.appointment?.service?.service_name ||
                      invoiceDetails?.appointment?.service_name ||
                      invoiceDetails?.service?.service_name ||
                      "—"}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={handleCloseEditPackages}
                disabled={isSavingPackages}
              >
                <X />
              </button>
            </div>

            {/* ================================================================ */}
            {/* MODAL BODY                                                         */}
            {/* ================================================================ */}

            <div className={styles.reminderModalBody}>
              {/* ============================================================ */}
              {/* BASE PACKAGES                                                   */}
              {/* ============================================================ */}

              <div className={styles.modalFieldBlock}>
                <h4>BASE PACKAGES</h4>

                {basePackages.length > 0 ? (
                  <PackageSelector
                    value={selectedBasePackageIds}
                    onChange={setSelectedBasePackageIds}
                    options={basePackages}
                    placeholder="Search base packages..."
                  />
                ) : (
                  <div className={styles.packageInput}>
                    <p>No base packages available for this service.</p>
                  </div>
                )}
              </div>

              {/* ============================================================ */}
              {/* ADD-ON PACKAGES                                                */}
              {/* ============================================================ */}

              <div className={styles.modalFieldBlock}>
                <h4>ADD-ON PACKAGES</h4>

                {addonPackages.length > 0 ? (
                  <AddOnPackageSelector
                    value={selectedAddonPackageIds}
                    onChange={setSelectedAddonPackageIds}
                    options={addonPackages}
                    placeholder="Search add-ons..."
                    showCheckbox
                  />
                ) : (
                  <div className={styles.packageInput}>
                    <span>No add-on packages available for this service.</span>
                  </div>
                )}
              </div>

              {/* ============================================================ */}
              {/* CUSTOM PACKAGE                                                 */}
              {/* ============================================================ */}

              <div className={styles.packageSection}>
                <div className={styles.packageSectionHeader}>
                  <h4 className={styles.packageSectionTitle}>CUSTOM PACKAGE</h4>

                  <button
                    type="button"
                    className={styles.addLineBtn}
                    onClick={handleAddCustomPackage}
                  >
                    + Add line
                  </button>
                </div>

                {customPackages.length === 0 ? (
                  <div className={styles.emptyCustomPackage}>
                    <p>No custom line items. Click "Add line" to add one.</p>
                  </div>
                ) : (
                  <div className={styles.customPackageList}>
                    {customPackages.map((item, index) => (
                      <div
                        key={`custom-package-${index}`}
                        className={styles.customPackageRow}
                      >
                        <input
                          type="text"
                          className={styles.customPackageName}
                          placeholder="Line item description"
                          value={item.package_name}
                          onChange={(e) =>
                            handleCustomPackageChange(
                              index,
                              "package_name",
                              e.target.value,
                            )
                          }
                        />

                        <span className={styles.currencySymbol}>$</span>

                        <input
                          type="number"
                          className={styles.customPackagePrice}
                          value={item.package_price}
                          min="0"
                          step="0.01"
                          onKeyDown={(e) => {
                            if (["+", "-", "e", "E"].includes(e.key)) {
                              e.preventDefault();
                            }
                          }}
                          onChange={(e) =>
                            handleCustomPackageChange(
                              index,
                              "package_price",
                              e.target.value,
                            )
                          }
                        />

                        <button
                          type="button"
                          className={styles.removeCustomPackageBtn}
                          onClick={() => handleRemoveCustomPackage(index)}
                        >
                          <X />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ============================================================ */}
              {/* PRICE SUMMARY                                                  */}
              {/* ============================================================ */}

              <div className={styles.priceModalFieldBlock}>
                <div className={styles.priceSummary}>
                  <h4>UPDATED PRICE SUMMARY</h4>

                  {/* Base packages */}
                  {selectedBasePackages.map((pkg: any, index: number) => (
                    <div
                      className={styles.priceRow}
                      key={`selected-base-${getPackageId(pkg)}-${index}`}
                    >
                      <span>{getPackageName(pkg)}</span>

                      <span>{formatCurrency(getPackagePrice(pkg))}</span>
                    </div>
                  ))}

                  {/* Add-on packages */}
                  {selectedAddonPackages.map((pkg: any, index: number) => (
                    <div
                      className={styles.priceRow}
                      key={`selected-addon-${getPackageId(pkg)}-${index}`}
                    >
                      <span>{getPackageName(pkg)}</span>

                      <span>{formatCurrency(getPackagePrice(pkg))}</span>
                    </div>
                  ))}

                  {/* Custom packages */}
                  {customPackages
                    .filter((pkg) => pkg.package_name.trim() !== "")
                    .map((pkg, index) => (
                      <div className={styles.priceRow} key={`custom-${index}`}>
                        <span>{pkg.package_name}</span>

                        <span>{formatCurrency(pkg.package_price)}</span>
                      </div>
                    ))}

                  {/* Upgrade packages */}
                  {upgradePackages.map((pkg: any, index: number) => (
                    <div className={styles.priceRow} key={`upgrade-${index}`}>
                      <span>
                        Package Upgrade For {pkg?.pricing_tier_name || "—"}
                      </span>

                      <span>
                        {formatCurrency(
                          pkg?.total ?? pkg?.pricing_tier_price ?? 0,
                        )}
                      </span>
                    </div>
                  ))}

                  <div className={styles.priceDivider} />

                  {/* Subtotal */}
                  <div className={styles.priceRow}>
                    <span>Subtotal</span>

                    <span>{formatCurrency(packageSubtotal)}</span>
                  </div>

                  {/* Discount */}
                  <div className={styles.priceRow}>
                    <span>Discount</span>

                    <span>−{formatCurrency(calculatedDiscount)}</span>
                  </div>

                  {/* GST */}
                  <div className={styles.priceRow}>
                    <span>GST ({gstPercent}%)</span>

                    <span>{formatCurrency(calculatedGst)}</span>
                  </div>

                  <div className={styles.priceDivider} />

                  {/* Total */}
                  <div className={styles.priceRow}>
                    <strong>Total</strong>

                    <strong>{formatCurrency(calculatedGrossTotal)}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* ================================================================ */}
            {/* MODAL FOOTER                                                       */}
            {/* ================================================================ */}

            <div className={styles.reminderModalFooter}>
              <p className="mb-0">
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
