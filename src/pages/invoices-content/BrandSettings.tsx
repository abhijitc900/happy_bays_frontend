import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./brandsettings.module.css";
import { AlertCircle, Save } from "lucide-react";
import PageLoader from "../../components/loader/PageLoader";
import { toast } from "sonner";

// ─── Schema ──────────────────────────────────────────────────────────────────

const isValidPhoneNumber = (value: string) => {
  const trimmedValue = value.trim();

  const allowedFormat =
    /^(\d{10}|\d{3}-\d{3}-\d{4}|\(\d{3}\)\s\d{3}-\d{4}|\+1\s\d{3}\s\d{3}\s\d{4})$/.test(
      trimmedValue,
    );

  return allowedFormat;
};
const schema = z.object({
  company_name: z.string().min(1, "Company name is required"),
  subtitle: z.string().optional(),
  company_phone: z
    .string()
    .trim()
    .min(1, "Phone number is required")
    .refine(isValidPhoneNumber, {
      message:
        "Phone number must be like 4033705050, 403-370-5050, (403) 370-5050, or +1 403 370 5050",
    }),
  company_email: z.string().email("Enter a valid email"),
  website: z.string().optional(),
  header_message: z.string().optional(),
  footer_message: z.string().optional(),
  quote_footer_message: z.string().optional(),
  business_address: z.string().min(5, "Business addres is required"),
  gst_reg_no: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[0-9]{9}RT[0-9]{4}$/,
      "Enter a valid GST number. Example: 826201915RT0001",
    ),
});

type FormData = z.infer<typeof schema>;

// ─── Types ────────────────────────────────────────────────────────────────────
type BrandDetail = FormData & { mast_invoice_brand_id: number };

type Brand = {
  id: number;
  brand_name: string;
  brand_logo: string;
  status: number;
  brand_details: BrandDetail | null;
};

type ServiceDefault = {
  service_id: number;
  brand_id: number;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className={styles.fieldError}>{message}</p> : null;

const Label = ({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) => (
  <span className={styles.label}>
    {children}
    {required && <span className={styles.required}> *</span>}
  </span>
);

const EMPTY_FORM: FormData = {
  company_name: "",
  subtitle: "",
  company_phone: "",
  company_email: "",
  website: "",
  header_message: "",
  footer_message: "",
  quote_footer_message: "",
  business_address: "",
  gst_reg_no: "",
};

export default function BrandSettings() {
  const [masterServices, setMasterServices] = useState(() => {
    const servicesRaw = localStorage.getItem("master-services");
    return servicesRaw ? JSON.parse(servicesRaw) : [];
  });
  const [brands, setBrands] = useState<Brand[]>([]);
  const [activeBrandId, setActiveBrandId] = useState<number | null>(null);
  const [formCache, setFormCache] = useState<Record<number, FormData>>({});
  const [tabErrors, setTabErrors] = useState<Record<number, boolean>>({}); // which tabs have errors
  const [serviceDefaults, setServiceDefaults] = useState<ServiceDefault[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const activeBrand = brands.find((b) => b.id === activeBrandId);
  const [brandName, setBrandName] = useState(
    activeBrand?.brand_name?.toUpperCase() || "",
  );
  const pendingValidation = useRef(false);
  const formCacheRef = useRef<Record<number, FormData>>({});

  const {
    register,
    handleSubmit,
    watch,
    reset,
    getValues,
    trigger,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY_FORM,
  });

  const companyName = watch("company_name");

  // ── Fetch settings ────────────────────────────────────────────────────────
  const fetchSettings = async () => {
    setLoading(true);
    try {
      const res = await apiCallWithToken({ url: "invoice-settings" });
      if (!res.success) return;

      const data: Brand[] = res.data ?? [];
      setBrands(data);

      const cache: Record<number, FormData> = {};
      data.forEach((b) => {
        const d = b.brand_details;
        cache[b.id] = d
          ? {
              company_name: d.company_name ?? "",
              subtitle: d.subtitle ?? "",
              company_phone: d.company_phone ?? "",
              company_email: d.company_email ?? "",
              website: d.website ?? "",
              header_message: d.header_message ?? "",
              footer_message: d.footer_message ?? "",
              quote_footer_message: d.quote_footer_message ?? "",
              business_address: d.business_address ?? "",
              gst_reg_no: d.gst_reg_no ?? "",
            }
          : { ...EMPTY_FORM };
      });
      console.log("FORm cahce", cache);
      setFormCache(cache);
      formCacheRef.current = cache;

      if (data.length > 0) {
        setActiveBrandId(data[0].id);
        reset(cache[data[0].id] ?? EMPTY_FORM);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchMasterServices = async () => {
    try {
      const res = await apiCallWithToken({ url: "master-services" });

      if (!res.success) return;

      const services = res.data;

      setMasterServices(services);

      setServiceDefaults(
        services.map((service: any) => ({
          service_id: service.service_id,
          brand_id: service.default_brand?.id ?? "",
        })),
      );
    } catch (error) {
      console.error(error);
    }
  };

  const fetchBrands = async () => {
    setLoading(true);
    try {
      const res = await apiCallWithToken({ url: "invoice-brands" });
      if (!res.success) return;
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMasterServices();
    fetchBrands();
    fetchSettings();
  }, []);

  // ── Switch tab ────────────────────────────────────────────────────────────
  const handleTabChange = (id: number) => {
    const current = getValues();

    const updatedCache = {
      ...formCache,
      ...(activeBrandId ? { [activeBrandId]: current } : {}),
    };

    setFormCache(updatedCache);
    formCacheRef.current = updatedCache;
    setActiveBrandId(id);
  };

  useEffect(() => {
    if (activeBrandId == null) return;

    reset(formCacheRef.current[activeBrandId] ?? EMPTY_FORM);

    if (pendingValidation.current) {
      pendingValidation.current = false;

      requestAnimationFrame(() => trigger());
    }
  }, [activeBrandId]);

  // ── Save All — validate all tabs before submitting ────────────────────────
  const onSubmit = async (currentValues: FormData) => {
    // merge active tab's current values into cache
    const updatedCache = { ...formCache };
    if (activeBrandId) updatedCache[activeBrandId] = currentValues;

    // validate ALL brands
    const newTabErrors: Record<number, boolean> = {};
    let firstErrorBrandId: number | null = null;

    brands.forEach((b) => {
      const result = schema.safeParse(updatedCache[b.id] ?? EMPTY_FORM);

      const hasError = !result.success;

      newTabErrors[b.id] = hasError;

      if (hasError && !firstErrorBrandId) {
        firstErrorBrandId = b.id;
      }
    });

    setTabErrors(newTabErrors);

    // if any tab has errors — jump to first errored tab
    if (firstErrorBrandId) {
      setFormCache(updatedCache);
      formCacheRef.current = updatedCache;
      if (firstErrorBrandId !== activeBrandId) {
        pendingValidation.current = true;
        setActiveBrandId(firstErrorBrandId);
      } else {
        trigger();
      }

      return;
    }

    // all valid — save
    setSaving(true);
    try {
      const payload = {
        brands: brands.map((b) => {
          const v = updatedCache[b.id] ?? EMPTY_FORM;
          return {
            mast_invoice_brand_id: b.id,
            company_name: v.company_name,
            subtitle: v.subtitle ?? "",
            company_phone: v.company_phone,
            company_email: v.company_email,
            website: v.website ?? "",
            header_message: v.header_message ?? "",
            footer_message: v.footer_message ?? "",
            quote_footer_message: v.quote_footer_message ?? "",
            business_address: v.business_address ?? "",
            gst_reg_no: v.gst_reg_no ?? "",
          };
        }),
        default_brands: serviceDefaults,
      };

      const res = await apiCallWithToken({
        url: "invoice-settings-update",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error("Failed to save brand settings");
        return;
      }
      toast.success(res.message);
      // clear all tab errors on success
      setTabErrors({});
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <div className={styles.wrap}>
      <PageLoader loading={loading} />

      {/* ── Default Brand by Service ──────────────────────────────────── */}
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Default Brand by Service</h3>
        <p className={styles.cardDesc}>
          Sets the default brand auto-selected on new appointments. Staff can
          override it per appointment.{" "}
          <strong>
            The chosen brand applies to both the invoice and all customer
            messages (confirmation, reminder, review).
          </strong>
        </p>
        <div className={styles.serviceDefaults}>
          {masterServices?.map((svc: any, i: number) => (
            <div key={svc.service_id} className={styles.serviceDefaultRow}>
              <span className={styles.serviceDefaultLabel}>
                {svc.service_name} <span className={styles.required}>*</span>
              </span>
              <select
                className={styles.serviceDefaultSelect}
                value={serviceDefaults[i]?.brand_id ?? ""}
                required
                onChange={(e) =>
                  setServiceDefaults((prev) => {
                    const updated = [...prev];
                    updated[i] = {
                      ...updated[i],
                      service_id: svc.service_id,
                      brand_id: Number(e.target.value),
                    };
                    return updated;
                  })
                }
              >
                <option value="">— Select brand —</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.brand_name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* ── Brand Tabs + Form ─────────────────────────────────────────── */}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className={`${styles.card} mb-3`}>
          {/* Tabs */}
          <div className={styles.tabBar}>
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`${styles.tab} ${
                  activeBrandId === b.id
                    ? styles.tabActive
                    : tabErrors[b.id]
                      ? styles.tabError
                      : ""
                }`}
                onClick={() => handleTabChange(b.id)}
              >
                {b.brand_name}
                {tabErrors[b.id] && (
                  <AlertCircle size={13} className={styles.tabErrorIcon} />
                )}
              </button>
            ))}
          </div>

          {/* Brand logo + name */}
          {activeBrand && (
            <div className={styles.brandHeader}>
              <img
                src={`${BASE_URL}/${activeBrand.brand_logo}`}
                alt={activeBrand.brand_name}
                className={styles.brandLogo}
              />
              <strong className={styles.brandName}>
                {companyName || activeBrand?.brand_name?.toUpperCase()}
              </strong>
            </div>
          )}

          {/* Form */}

          <div className={styles.grid2}>
            <div className="mb-3">
              <Label required={true}>COMPANY NAME</Label>
              <input
                className={inp(!!errors.company_name)}
                placeholder="HAPPY BAYS CAR WASH"
                // onChange={(e: any) => setBrandName(e.target.value)}
                {...register("company_name")}
              />
              <FieldError message={errors.company_name?.message} />
            </div>
            <div className="mb-3">
              <Label>SUBTITLE / TAGLINE</Label>
              <input
                className={inp(false)}
                placeholder="& Detail Centre"
                {...register("subtitle")}
              />
            </div>
          </div>

          <div className={styles.grid2}>
            <div className="mb-3">
              <Label required={true}>PHONE</Label>
              <input
                className={inp(!!errors.company_phone)}
                placeholder="403-247-8338"
                onKeyDown={(e) => {
                  const allowedKeys = [
                    "Backspace",
                    "Delete",
                    "Tab",
                    "ArrowLeft",
                    "ArrowRight",
                    "Home",
                    "End",
                  ];

                  const allowedCharacters = /^[0-9+\-()\s]$/;

                  if (
                    !allowedCharacters.test(e.key) &&
                    !allowedKeys.includes(e.key)
                  ) {
                    e.preventDefault();
                  }

                  const digitsOnly = e.currentTarget.value.replace(/\D/g, "");

                  if (
                    /^\d$/.test(e.key) &&
                    digitsOnly.length >= 11 &&
                    window.getSelection()?.toString() === ""
                  ) {
                    e.preventDefault();
                  }
                }}
                {...register("company_phone")}
              />
              <FieldError message={errors.company_phone?.message} />
            </div>
            <div className="mb-3">
              <Label required={true}>EMAIL</Label>
              <input
                className={inp(!!errors.company_email)}
                type="email"
                placeholder="info@happybays.ca"
                {...register("company_email")}
              />
              <FieldError message={errors.company_email?.message} />
            </div>
          </div>

          <div className="mb-3">
            <Label>WEBSITE</Label>
            <input
              className={inp(false)}
              placeholder="www.happybays.ca"
              {...register("website")}
            />
          </div>
          <div className={`${styles.divider} mb-3`} />
          <div className="mb-3">
            <Label>TOP MESSAGE (ABOVE INVOICE HEADER)</Label>
            <textarea
              className={`${inp(false)} ${styles.textarea}`}
              rows={2}
              {...register("header_message")}
            />
          </div>

          <div className="mb-3">
            <Label>FOOTER / THANK-YOU MESSAGE (AT BOTTOM)</Label>
            <textarea
              className={`${inp(false)} ${styles.textarea}`}
              rows={3}
              placeholder="Thank you for choosing Happy Bays — we appreciate your business!"
              {...register("footer_message")}
            />
          </div>
          <div className="mb-3">
            <Label>Quote Footer Text</Label>
            <textarea
              className={`${inp(false)} ${styles.textarea}`}
              rows={3}
              placeholder="Terms or notes shown at the bottom of every quote"
    {...register("quote_footer_message")}
            />
          </div>
        </div>

        <div className={styles.card}>
          <div className="mb-3">
            <Label required={true}>BUSINESS ADDRESS</Label>
            <input
              className={inp(!!errors.business_address)}
              placeholder="4634 16 Ave NW Calgary, AB"
              {...register("business_address")}
            />
            <FieldError message={errors.business_address?.message} />
          </div>
          <div className="mb-3">
            <Label required={true}>GST REGISTRATION NUMBER</Label>
            <input
              className={inp(!!errors.gst_reg_no)}
              placeholder="826201915RT0001"
              {...register("gst_reg_no")}
            />
            <FieldError message={errors.gst_reg_no?.message} />
          </div>
        </div>

        {/* Save bar */}
        <div className={styles.saveBar}>
          <p className={styles.saveHint}>
            Saves all three brand profiles and shared fields together.
          </p>
          <button type="submit" className={styles.saveBtn} disabled={saving}>
            <Save size={15} />
            {saving ? "Saving…" : "Save All Brands"}
          </button>
        </div>
      </form>
    </div>
  );
}
