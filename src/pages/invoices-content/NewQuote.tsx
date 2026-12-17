import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, Controller, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { set, z } from "zod";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ChevronLeft, Plus } from "lucide-react";

import styles from "./newQuote.module.css";
import { apiCallWithToken } from "../../axios/apiCall";
import { useAppointmentOptions } from "../../hooks/useAppointmentOptions";
import PackageSelector from "../appointment/PackageSelector"; // TODO: adjust to where PackageSelector lives
import PageLoader from "../../components/loader/PageLoader";
import { getFirstErrorMessage } from "../../utils/helper";

/* ────────────────────────────────────────────────────────────────────────────
   Assumptions to confirm with your backend (change here only)
   ──────────────────────────────────────────────────────────────────────────── */
const QUOTE_API = {
  create: "quotes", // POST
  nextCode: "quotes",
  list: "quotes", // GET -> { quote_code: "Q-1006" } (optional)
};
const QUOTES_LIST_ROUTE = "/invoices"; // page that holds the Quotes tab
const GST_RATE = 0.05;

/* ────────────────────────────────────────────────────────────────────────────
   Schema
   ──────────────────────────────────────────────────────────────────────────── */

type CustomerMatch = {
  customer_id: number;
  customer_email: string | null;
  customer_name: string;
  customer_phone: string;
  last_appointment: any | null;
  is_selected?: boolean;
};
const schema = z
  .object({
    mast_invoice_brand_id: z.number().optional(),
    appt_service_id: z.number().min(1, "Service is required"),

    customer_name: z.string().trim().min(2, "Name is required"),
    customer_phone: z
      .string()
      .min(10, "Enter a valid phone number.")
      .max(15, "Phone number cannot exceed 15 characters.")
      .regex(
        /^[\d\s()+-]+$/,
        "Allowed formats: 4033705050, 403-370-5050, (403) 370-5050, +1 403 370 5050",
      ),
    customer_email: z
      .string()
      .email("Enter a valid email")
      .optional()
      .or(z.literal("")),

    mast_price_tier_id: z.number().optional(),
    appt_car_year: z
      .string()
      .regex(/^(\d{4})?$/, "Enter a valid 4-digit year")
      .optional(),
    appt_make_id: z.number().optional(),
    appt_model_id: z.number().optional(),
    car_plate_no: z.string().max(30, "Max 30 characters").optional(),

    base_packages: z.array(z.number()),
    addon_packages: z.array(z.number()),
    custom_packages: z.array(
      z.object({
        package_name: z.string(),
        package_price: z.number().min(0).optional(),
      }),
    ),

    discount_type: z.enum(["PERCENTAGE", "FIXED"]),
    discount_value: z.number().min(0, "Cannot be negative").optional(),
    customer_id: z.number().nullable().optional(),
    notes: z.string().max(1000, "Max 1000 characters").optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.discount_type === "PERCENTAGE" &&
      (data.discount_value ?? 0) > 100
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["discount_value"],
        message: "Percentage cannot exceed 100.",
      });
    }
  });

type FormData = z.infer<typeof schema>;

/* ────────────────────────────────────────────────────────────────────────────
   Helpers
   ──────────────────────────────────────────────────────────────────────────── */
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const formatMoney = (n: number) => `$${round2(n).toFixed(2)}`;
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Digits only; drops the +1 country code so "+1 403 370 5050" -> 4033705050.
// Adjust if your API stores phone numbers in another format.
const toLookupPhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1")
    ? digits.slice(1)
    : digits;
};

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className={styles.fieldError}>{message}</p> : null;

const Label = ({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: React.ReactNode;
}) => (
  <label className={styles.label} htmlFor={htmlFor}>
    {children}
  </label>
);

/* ────────────────────────────────────────────────────────────────────────────
   Searchable select (used for Make and Model)
   ──────────────────────────────────────────────────────────────────────────── */
type Option = { value: number; label: string };

function SearchSelect({
  id,
  value,
  options,
  placeholder,
  disabled,
  loading,
  onChange,
}: {
  id: string;
  value?: number;
  options: Option[];
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
  onChange: (value: number | undefined) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? options.filter((o) => o.label.toLowerCase().includes(q))
      : options;
  }, [options, query]);

  const choose = (next: number | undefined) => {
    onChange(next);
    setOpen(false);
    setQuery("");
  };

  return (
    <div
      className={styles.combo}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setOpen(false);
          setQuery("");
        }
      }}
    >
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        autoComplete="off"
        className={styles.input}
        disabled={disabled}
        placeholder={placeholder}
        value={open ? query : (selected?.label ?? "")}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            setQuery("");
          }
          if (e.key === "Enter") {
            e.preventDefault(); // do not submit the form
            if (open && filtered[0]) choose(filtered[0].value);
          }
        }}
      />

      {open && !disabled && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className={styles.comboList}
          onMouseDown={(e) => e.preventDefault()} // keep focus on the input
        >
          {value ? (
            <li>
              <button
                type="button"
                className={`${styles.comboItem} ${styles.comboClear}`}
                onClick={() => choose(undefined)}
              >
                Clear selection
              </button>
            </li>
          ) : null}

          {loading ? (
            <li className={styles.comboEmpty}>Loading…</li>
          ) : filtered.length === 0 ? (
            <li className={styles.comboEmpty}>No matches</li>
          ) : (
            filtered.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={o.value === value}
                  className={`${styles.comboItem} ${o.value === value ? styles.comboItemActive : ""
                    }`}
                  onClick={() => choose(o.value)}
                >
                  {o.label}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────────────────
   Page
   ──────────────────────────────────────────────────────────────────────────── */
export default function NewQuote() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = !!id;
  const [quoteNumber, setQuoteNumber] = useState<string | null>(null);
  const [quote_date, setQuoteDate] = useState<string>(todayStr());
  const quoteDateRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [nextCode, setNextCode] = useState<string | null>(null);

  const searchedPhoneRef = useRef<string | null>(null);
  const brandTouchedRef = useRef(isEdit);
  const tierInitRef = useRef(isEdit);
  const [matches, setMatches] = useState<CustomerMatch[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<
    number | "new" | null
  >(null);
  const [autoSelected, setAutoSelected] = useState(false);
  const [customerMessage, setCustomerMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    getValues,
    clearErrors,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: {
      appt_service_id: 0,
      mast_price_tier_id: -1,
      base_packages: [],
      addon_packages: [],
      custom_packages: [{ package_name: "", package_price: undefined }],
      discount_type: "PERCENTAGE",
    },
  });

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "custom_packages",
  });

  const serviceId = watch("appt_service_id");
  const brandId = watch("mast_invoice_brand_id");
  const tierId = watch("mast_price_tier_id");
  const makeId = watch("appt_make_id");
  const modelId = watch("appt_model_id");
  const baseIds = watch("base_packages") || [];
  const addonIds = watch("addon_packages") || [];
  const customPackages = watch("custom_packages") || [];
  const discountType = watch("discount_type");
  const discountValue = watch("discount_value");

  /* Dropdown data: service types, brands, makes, models, tiers, packages */
  const {
    makes,
    models,
    tiers,
    serviceTypes,
    brands,
    basePackages,
    addonPackages,
    loadingMakes,
    loadingModels,
  } = useAppointmentOptions(makeId || null, serviceId);
  const getLastVehicle = (d: any) => {
    if (!d) return "No vehicle";
    const make = (makes || []).find(
      (m: any) => m.make_id === d.appt_make_id,
    )?.make_name;
    return [d.appt_car_year, make].filter(Boolean).join(" ") || "No vehicle";
  };

  // const applyCustomer = (c: CustomerMatch) => {
  //   const d = c.last_appointment;

  //   setSelectedCustomerId(c.customer_id);
  //   setCustomerMessage(null);

  //   setValue("customer_id", c.customer_id, { shouldDirty: true });
  //   setValue("customer_name", c.customer_name ?? "", {
  //     shouldValidate: true,
  //     shouldDirty: true,
  //   });
  //   setValue("customer_email", c.customer_email ?? "", {
  //     shouldValidate: true,
  //     shouldDirty: true,
  //   });

  //   if (!d) {
  //     setValue("appt_car_year", "", { shouldDirty: true });
  //     setValue("appt_make_id", undefined, { shouldDirty: true });
  //     setValue("appt_model_id", undefined, { shouldDirty: true });
  //     return;
  //   }

  //   setValue("appt_car_year", d.appt_car_year ? String(d.appt_car_year) : "", {
  //     shouldDirty: true,
  //   });
  //   setValue(
  //     "appt_make_id",
  //     d.appt_make_id ? Number(d.appt_make_id) : undefined,
  //     { shouldDirty: true },
  //   );
  //   setValue(
  //     "appt_model_id",
  //     d.appt_model_id ? Number(d.appt_model_id) : undefined,
  //     { shouldDirty: true },
  //   );

  //   if (
  //     d.appt_service_id &&
  //     Number(d.appt_service_id) !== Number(getValues("appt_service_id"))
  //   ) {
  //     setValue("appt_service_id", Number(d.appt_service_id), {
  //       shouldValidate: true,
  //       shouldDirty: true,
  //     });
  //     setValue("base_packages", []);
  //     setValue("addon_packages", []);
  //     brandTouchedRef.current = false;
  //   }
  // };
  const applyCustomer = (c: CustomerMatch) => {
    setSelectedCustomerId(c.customer_id);
    setCustomerMessage(null);

    setValue("customer_id", c.customer_id, { shouldDirty: true });
    setValue("customer_name", c.customer_name ?? "", {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("customer_email", c.customer_email ?? "", {
      shouldValidate: true,
      shouldDirty: true,
    });
  };
  // typed phone: calls the API and fills the match list
  // const findCustomers = async (number: string) => {
  //   setLookingUp(true);
  //   try {
  //     const res = await apiCallWithToken({
  //       url: `/customers/find-by-phone/${encodeURIComponent(number)}`,
  //     });

  //     const list: CustomerMatch[] = res.success
  //       ? Array.isArray(res.data)
  //         ? res.data
  //         : res.data
  //           ? [res.data]
  //           : []
  //       : [];

  //     if (!list.length) {
  //       setMatches([]);
  //       setSelectedCustomerId(null);
  //       setAutoSelected(false);
  //       setValue("customer_id", null);
  //       setCustomerMessage("New customer — enter their details below.");
  //       return;
  //     }

  //     const sorted = [...list].sort(
  //       (a, b) =>
  //         (b.last_appointment?.appointment_date ?? "").localeCompare(
  //           a.last_appointment?.appointment_date ?? "",
  //         ) ||
  //         (b.last_appointment?.appt_id ?? 0) -
  //           (a.last_appointment?.appt_id ?? 0),
  //     );

  //     setMatches(sorted);

  //     if (sorted.length > 1) {
  //       setSelectedCustomerId(null);
  //       setAutoSelected(false);
  //       setValue("customer_id", null);
  //       setValue("customer_name", "");
  //       setValue("customer_email", "");
  //       setCustomerMessage("Multiple customers found — please select one.");
  //       return;
  //     }

  //     setAutoSelected(true);
  //     applyCustomer(sorted[0]);
  //   } catch (error) {
  //     console.error("Customer lookup failed:", error);
  //   } finally {
  //     setLookingUp(false);
  //   }
  // };
  // TEMP: sirf response log karne ke liye
  const logQuoteCustomerSearch = async (number: string) => {
    try {
      const res = await apiCallWithToken({
        url: `/quotes-customer-search/${encodeURIComponent(number)}`,
      });
      console.log("quotes-customer-search response:", res);
      console.log("quotes-customer-search data:", res?.data);
    } catch (error) {
      console.error("quotes-customer-search failed:", error);
    }
  };
  const findCustomers = async (
    number: string,
    editCustomerId?: number | null, // pass only in edit mode
  ) => {
    const displayOnly = editCustomerId !== undefined;
    setLookingUp(true);
    logQuoteCustomerSearch(number);
    try {
      const res = await apiCallWithToken({
        url: `/customers/find-by-phone/${encodeURIComponent(number)}`,
      });

      const list: CustomerMatch[] = res.success
        ? Array.isArray(res.data)
          ? res.data
          : res.data
            ? [res.data]
            : []
        : [];

      if (!list.length) {
        setMatches([]);
        if (displayOnly) return;            // ← new: leave the form alone
        setSelectedCustomerId(null);
        setAutoSelected(false);
        setValue("customer_id", null);
        setCustomerMessage("New customer — enter their details below.");
        return;
      }

      const sorted = [...list].sort(
        (a, b) =>
          (b.last_appointment?.appointment_date ?? "").localeCompare(
            a.last_appointment?.appointment_date ?? "",
          ) ||
          (b.last_appointment?.appt_id ?? 0) -
          (a.last_appointment?.appt_id ?? 0),
      );

      setMatches(sorted);

      if (displayOnly) {                    // ← new: show the list, highlight the saved customer
        setSelectedCustomerId(editCustomerId);
        setAutoSelected(false);
        return;
      }

      if (sorted.length > 1) {
        setSelectedCustomerId(null);
        setAutoSelected(false);
        setValue("customer_id", null);
        setValue("customer_name", "");
        setValue("customer_email", "");
        setCustomerMessage("Multiple customers found — please select one.");
        return;
      }

      setAutoSelected(true);
      applyCustomer(sorted[0]);
    } catch (error) {
      console.error("Customer lookup failed:", error);
    } finally {
      setLookingUp(false);
    }
  };

  // clicked from the list: no API call
  const pickMatch = (c: CustomerMatch) => {
    setAutoSelected(false);
    applyCustomer(c);
  };

  const pickNewCustomer = () => {
    setSelectedCustomerId("new");
    setAutoSelected(false);
    setCustomerMessage(null);
    setValue("customer_id", null, { shouldDirty: true });
    setValue("customer_name", "", { shouldDirty: true });
    setValue("customer_email", "", { shouldDirty: true });
  };

  const makeOptions: Option[] = useMemo(
    () =>
      (makes || []).map((m: any) => ({ value: m.make_id, label: m.make_name })),
    [makes],
  );
  const modelOptions: Option[] = useMemo(
    () =>
      (models || []).map((m: any) => ({
        value: m.model_id,
        label: m.model_name,
      })),
    [models],
  );

  /* Next quote number for the header subtitle */
  /* Preview of the next quote number: highest existing number + 1 */
  useEffect(() => {
    if (isEdit) return;
    (async () => {
      try {
        const res = await apiCallWithToken({
          url: QUOTE_API.list, // "quotes"
          params: { per_page: 100 },
        });
        if (!res.success) return;

        const body = res.data;
        // paginator: { data: [...] }  |  plain array: [...]
        const rows: any[] = Array.isArray(body) ? body : (body?.data ?? []);

        let max = 1000; // no quotes yet -> first one is Q-1001
        let prefix = "Q-";

        rows.forEach((q) => {
          const m = String(q.quote_number ?? "").match(/^(\D*)(\d+)$/);
          if (!m) return;
          const n = Number(m[2]);
          if (n > max) {
            max = n;
            prefix = m[1] || "Q-";
          }
        });

        setNextCode(`${prefix}${max + 1}`);
      } catch {
        /* subtitle falls back to the generic message */
      }
    })();
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const res = await apiCallWithToken({ url: `/quotes/${id}` });
        if (!res.success) {
          toast.error(res.message || "Failed to load quote");
          return;
        }
        if (cancelled) return;

        const q = res.data;
        const items: any[] = q.items ?? [];
        const custom = items
          .filter((i) => i.package_type === "custom")
          .map((i) => ({
            package_name: i.package_name,
            package_price: Number(i.unit_price),
          }));

        // stop the phone-lookup effect from overwriting the form
        searchedPhoneRef.current = toLookupPhone(q.customer_phone ?? "");
        setQuoteNumber(q.quote_number);
        setQuoteDate(q.quote_date);
        quoteDateRef.current = q.quote_date;

        reset({
          mast_invoice_brand_id: q.mast_invoice_brand_id ?? undefined,
          appt_service_id: q.service_id,
          customer_id: q.customer_id ?? null,
          customer_name: q.customer_name ?? "",
          customer_phone: q.customer_phone ?? "",
          customer_email: q.customer_email ?? "",
          mast_price_tier_id: q.pricing_tier_id ?? -1,
          appt_car_year: q.vehicle_year ? String(q.vehicle_year) : "",
          appt_make_id: q.make_id ?? undefined,
          appt_model_id: q.model_id ?? undefined,
          car_plate_no: q.license_plate ?? "",
          base_packages: items
            .filter((i) => i.package_type === "base")
            .map((i) => Number(i.package_id)),
          addon_packages: items
            .filter((i) => i.package_type === "addon")
            .map((i) => Number(i.package_id)),
          custom_packages: custom.length
            ? custom
            : [{ package_name: "", package_price: undefined }],
          discount_type: String(q.discount_type).toUpperCase() as
            | "PERCENTAGE"
            | "FIXED",
          discount_value: Number(q.discount_value) || 0,
          notes: q.notes ?? "",
        });
        findCustomers(toLookupPhone(q.customer_phone ?? ""), q.customer_id ?? null);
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
  /* Select the first service once the list loads */
  useEffect(() => {
    if (serviceTypes?.length && !serviceId) {
      setValue("appt_service_id", serviceTypes[0].service_id, {
        shouldValidate: true,
      });
    }
  }, [serviceTypes, serviceId, setValue]);

  /* Business brand follows the service's default brand until the user picks one */
  useEffect(() => {
    if (isEdit) return;
    if (brandTouchedRef.current || !serviceId) return;

    const service: any = serviceTypes?.find(
      (s: any) => s.service_id === Number(serviceId),
    );
    const defaultBrandId = service?.default_brand?.id;

    if (defaultBrandId && defaultBrandId !== brandId) {
      setValue("mast_invoice_brand_id", defaultBrandId, { shouldDirty: true });
    } else if (!brandId && !defaultBrandId && brands?.length) {
      setValue("mast_invoice_brand_id", brands[0].id, { shouldDirty: true });
    }
  }, [serviceId, serviceTypes, brands, brandId, setValue]);

  /* Pre-select the "Regular" pricing tier when tiers load */
  useEffect(() => {
    if (!tiers?.length || tierInitRef.current) return;
    tierInitRef.current = true;

    const regular = tiers.find(
      (t: any) => String(t.tier_name).toLowerCase() === "regular",
    );
    if (regular) setValue("mast_price_tier_id", regular.id);
  }, [tiers, setValue]);

  /* Customer lookup by phone: fills name and email */
  const customerSearchWithNumber = async (number: string) => {
    setLookingUp(true);

    try {
      const res = await apiCallWithToken({
        url: `/customers/find-by-phone/${encodeURIComponent(number)}`,
      });

      if (!res.success || !res.data) return;

      setValue("customer_name", res.data.customer_name ?? "", {
        shouldValidate: true,
        shouldDirty: true,
      });
      setValue("customer_email", res.data.customer_email ?? "", {
        shouldValidate: true,
        shouldDirty: true,
      });
    } catch (error) {
      console.error("Customer lookup failed:", error);
    } finally {
      setLookingUp(false);
    }
  };

  const phoneRegister = register("customer_phone");
  const phoneValue = watch("customer_phone") || "";

  // useEffect(() => {
  //   const digits = toLookupPhone(phoneValue);

  //   if (digits.length < 10) {
  //     searchedPhoneRef.current = null; // allow a new search after editing
  //     return;
  //   }

  //   if (searchedPhoneRef.current === digits) return;
  //   searchedPhoneRef.current = digits;

  //   customerSearchWithNumber(digits);
  //   // eslint-disable-next-line react-hooks/exhaustive-deps
  // }, [phoneValue]);
  useEffect(() => {
    const digits = toLookupPhone(phoneValue);

    if (digits.length < 10) {
      searchedPhoneRef.current = null;
      setMatches([]);
      setSelectedCustomerId(null);
      setAutoSelected(false);
      setCustomerMessage(null);
      return;
    }

    if (searchedPhoneRef.current === digits) return;
    searchedPhoneRef.current = digits;

    findCustomers(digits); // was: customerSearchWithNumber(digits)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phoneValue]);
  /* Summary */
  // const summary = useMemo(() => {
  //   const allBase = (basePackages || []).flatMap((g: any) => g.items || []);
  //   const allAddon = (addonPackages || []).flatMap((g: any) => g.items || []);

  //   const base = allBase
  //     .filter((p: any) => baseIds.includes(p.id))
  //     .reduce((sum: number, p: any) => sum + Number(p.price || 0), 0);

  //   const addon = allAddon
  //     .filter((p: any) => addonIds.includes(p.id))
  //     .reduce((sum: number, p: any) => sum + Number(p.price || 0), 0);

  //   const custom = customPackages.reduce(
  //     (sum, p) => sum + Number(p?.package_price || 0),
  //     0,
  //   );

  //   const subtotal = base + addon + custom;
  //   const entered = Number(discountValue) || 0;
  //   const rawDiscount =
  //     discountType === "PERCENTAGE" ? subtotal * (entered / 100) : entered;
  //   const discount = Math.min(Math.max(rawDiscount, 0), subtotal);

  //   const taxable = subtotal - discount;
  //   const gst = taxable * GST_RATE;

  //   return { subtotal, discount, gst, total: taxable + gst };
  // }, [
  //   basePackages,
  //   addonPackages,
  //   baseIds,
  //   addonIds,
  //   customPackages,
  //   discountType,
  //   discountValue,
  // ]);
  const summary = useMemo(() => {
    const allBase = (basePackages || []).flatMap((g: any) => g.items || []);
    const allAddon = (addonPackages || []).flatMap((g: any) => g.items || []);

    const nameOf = (p: any) =>
      p.name ?? p.package_name ?? p.pck_name ?? p.title ?? "Package";

    // every selected item, shown as a line in the summary
    const lines = [
      ...allBase
        .filter((p: any) => baseIds.includes(p.id))
        .map((p: any) => ({
          key: `base-${p.id}`,
          name: nameOf(p),
          price: Number(p.price || 0),
        })),

      ...allAddon
        .filter((p: any) => addonIds.includes(p.id))
        .map((p: any) => ({
          key: `addon-${p.id}`,
          name: nameOf(p),
          price: Number(p.price || 0),
        })),

      ...customPackages
        .map((p, i) => ({ p, i }))
        .filter(
          ({ p }) => p?.package_name?.trim() || Number(p?.package_price) > 0,
        )
        .map(({ p, i }) => ({
          key: `custom-${i}`,
          name: p.package_name?.trim() || `Custom package ${i + 1}`,
          price: Number(p.package_price || 0),
        })),
    ];

    const subtotal = lines.reduce((sum, l) => sum + l.price, 0);
    const entered = Number(discountValue) || 0;
    const rawDiscount =
      discountType === "PERCENTAGE" ? subtotal * (entered / 100) : entered;
    const discount = Math.min(Math.max(rawDiscount, 0), subtotal);

    const taxable = subtotal - discount;
    const gst = taxable * GST_RATE;

    return { lines, subtotal, discount, gst, total: taxable + gst };
  }, [
    basePackages,
    addonPackages,
    baseIds,
    addonIds,
    customPackages,
    discountType,
    discountValue,
    JSON.stringify(customPackages),
  ]);
  /* Actions */
  const goBack = () =>
    navigate(QUOTES_LIST_ROUTE, { state: { tab: "Quotes" } });

  const handleServiceChange = (id: number) => {
    setValue("appt_service_id", id, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setValue("base_packages", []);
    setValue("addon_packages", []);
    // replace([{ package_name: "", package_price: undefined }]);
    brandTouchedRef.current = false; // re-apply the new service's default brand
  };

  const onSubmit = async (data: FormData) => {
    const namedCustom = (data.custom_packages ?? [])
      .filter((p) => p.package_name?.trim() !== "")
      .map((p) => ({
        package_name: p.package_name.trim(),
        package_price: Number(p.package_price) || 0,
      }));


    const allBase = (basePackages || []).flatMap((g: any) => g.items || []);
    const allAddon = (addonPackages || []).flatMap((g: any) => g.items || []);

    const tier: any = (tiers || []).find(
      (t: any) => t.id === data.mast_price_tier_id,
    );
    const tierId = tier ? tier.id : null;
    const tierName = tier ? tier.tier_name : null;

    const buildItem = (type: "base" | "addon", p: any) => ({
      package_type: type,
      package_id: p.id,
      package_name: p.name,
      unit_price: Number(p.price) || 0,
      quantity: 1,
      pricing_tier_id: tierId,
      pricing_tier_name: tierName,
      pricing_tier_price: 0,
    });

    const items = [
      ...data.base_packages.flatMap((id) => {
        const p = allBase.find((x: any) => x.id === id);
        return p ? [buildItem("base", p)] : [];
      }),
      ...data.addon_packages.flatMap((id) => {
        const p = allAddon.find((x: any) => x.id === id);
        return p ? [buildItem("addon", p)] : [];
      }),
      ...namedCustom.map((p) => ({
        package_type: "custom",
        package_name: p.package_name,
        unit_price: p.package_price,
        quantity: 1,
      })),
    ];

    const payload = {
      quote_date: quoteDateRef.current ?? todayStr(),
      customer_name: data.customer_name.trim(),
      customer_phone: data.customer_phone,
      customer_email: data.customer_email || null,
      ...(data.customer_id ? { customer_id: data.customer_id } : {}),
      service_id: data.appt_service_id,
      brand_id: data.mast_invoice_brand_id ?? null,
      vehicle_year: data.appt_car_year ? Number(data.appt_car_year) : null,
      make_id:
        data.appt_make_id && data.appt_make_id > 0 ? data.appt_make_id : null,
      model_id:
        data.appt_model_id && data.appt_model_id > 0
          ? data.appt_model_id
          : null,
      license_plate: data.car_plate_no?.trim() || null,
      pricing_tier_id: tierId,
      pricing_tier_name: tierName,
      discount_type: data.discount_type.toLowerCase(), // "percentage" | "fixed"
      discount_value: Number(data.discount_value) || 0,
      items,
      notes: data.notes?.trim() || "",
    };

    try {
      setLoading(true);

      const res = await apiCallWithToken({
        url: isEdit ? `quotes/${id}` : QUOTE_API.create,
        method: isEdit ? "PUT" : "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to create quote");
        return;
      }

      toast.success(res.message || "Quote created successfully");
      const savedId = isEdit
        ? id
        : (res.data?.id ?? res.data?.quote_id ?? res.data?.data?.id);

      if (savedId) {
        navigate(`/quotes/${savedId}`, { replace: true });
      } else {

        goBack(); // fallback: Quotes list
      }
      // goBack();
      // navigate(`/quotes/${id}`);
    } catch (error) {
      console.error(error);
      toast.error(getFirstErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <div className={styles.page}>
      <PageLoader loading={loading} />

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Header */}
        <div className={styles.headerCard}>
          <div className={styles.headerLeft}>
            <button
              type="button"
              className={styles.backBtn}
              aria-label="Back to quotes"
              onClick={goBack}
            >
              <ChevronLeft size={18} />
            </button>

            <div>
              <h1 className={styles.title}>
                {isEdit ? "Edit Quote" : "New Quote"} {isEdit ? quoteNumber ?? "" : ""}
              </h1>
              <p className={styles.subtitle}>
                {isEdit
                  ? "The original quote number and creation date will be retained."
                  : nextCode
                    ? `Quote ${nextCode} will be assigned`
                    : "A quote number will be assigned when you save"}

              </p>
            </div>
          </div>

          <div className={styles.headerActions}>
            <button type="button" className={styles.cancelBtn} onClick={goBack}>
              Cancel
            </button>
            <button
              type="submit"
              className={styles.createBtn}
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Saving…"
                : isEdit
                  ? "Save Changes"
                  : "Create Quote"}
            </button>
          </div>
        </div>

        <div className={styles.grid}>
          {/* ───────── Left column ───────── */}
          <div className={styles.column}>
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Customer</h2>

              <div className={styles.fieldGroup}>
                <div>
                  <Label htmlFor="quote-phone">Phone</Label>
                  <input
                    id="quote-phone"
                    className={inp(!!errors.customer_phone)}
                    placeholder="Search by phone"
                    inputMode="tel"
                    autoComplete="off"
                    {...phoneRegister}
                    onKeyDown={(e) => {
                      const allowed = [
                        "Backspace",
                        "Delete",
                        "Tab",
                        "ArrowLeft",
                        "ArrowRight",
                        "Home",
                        "End",
                      ];
                      if (allowed.includes(e.key) || e.ctrlKey || e.metaKey)
                        return;

                      if (!/^[0-9+\-()\s]$/.test(e.key)) {
                        e.preventDefault();
                        return;
                      }
                      if (e.currentTarget.value.length >= 15)
                        e.preventDefault();
                    }}
                  />

                  {matches.length > 0 && (
                    <div className={styles.matchBox}>
                      <div className={styles.matchHeader}>
                        <span>
                          {matches.length > 1
                            ? `${matches.length} CUSTOMERS FOUND`
                            : "CUSTOMER FOUND"}
                        </span>
                        {autoSelected && (
                          <span className={styles.matchAuto}>
                            Selected automatically
                          </span>
                        )}
                      </div>

                      {matches.map((c) => (
                        <button
                          key={c.customer_id}
                          type="button"
                          className={`${styles.matchItem} ${selectedCustomerId === c.customer_id
                              ? styles.matchItemActive
                              : ""
                            }`}
                          onClick={() => pickMatch(c)}
                        >
                          <span className={styles.matchTop}>
                            <span className={styles.matchName}>
                              {c.customer_name}
                            </span>
                            <span className={styles.matchCode}>
                              C-{c.customer_id}
                            </span>
                          </span>
                          <span className={styles.matchMeta}>
                            Last visit:{" "}
                            <b>
                              {c.last_appointment?.appointment_date ||
                                "No visit"}
                            </b>
                            <span className={styles.matchGap} />
                            Last vehicle:{" "}
                            <b>{getLastVehicle(c.last_appointment)}</b>
                          </span>
                        </button>
                      ))}

                      <button
                        type="button"
                        className={`${styles.matchNew} ${selectedCustomerId === "new"
                            ? styles.matchNewActive
                            : ""
                          }`}
                        onClick={pickNewCustomer}
                      >
                        + Create New Customer with this phone number
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <Label htmlFor="quote-name">Name</Label>
                  <input
                    id="quote-name"
                    className={inp(!!errors.customer_name)}
                    placeholder="Full name"
                    {...register("customer_name")}
                  />
                  <FieldError message={errors.customer_name?.message} />
                </div>

                <div>
                  <Label htmlFor="quote-email">Email</Label>
                  <input
                    id="quote-email"
                    type="email"
                    className={inp(!!errors.customer_email)}
                    placeholder="email@example.com"
                    {...register("customer_email")}
                  />
                  <FieldError message={errors.customer_email?.message} />
                </div>
              </div>
            </section>

            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Packages &amp; Pricing</h2>

              <div className={styles.fieldGroup}>
                <div>
                  <Label>Base packages</Label>
                  <Controller
                    name="base_packages"
                    control={control}
                    render={({ field }) => (
                      <PackageSelector
                        value={field.value || []}
                        onChange={field.onChange}
                        options={basePackages}
                        placeholder="Select base packages…"
                      />
                    )}
                  />
                </div>

                <div>
                  <Label>Add-on packages</Label>
                  <Controller
                    name="addon_packages"
                    control={control}
                    render={({ field }) => (
                      <PackageSelector
                        value={field.value || []}
                        onChange={field.onChange}
                        options={addonPackages}
                        placeholder="Select add-ons…"
                        showCheckbox
                      />
                    )}
                  />
                </div>

                {fields.map((field, index) => (
                  <div key={field.id} className={styles.customBox}>
                    <div className={styles.customHead}>
                      <span className={styles.customTitle}>
                        Custom package {index + 1}
                      </span>

                      {fields.length > 1 && (
                        <button
                          type="button"
                          className={styles.removeBtn}
                          onClick={() => remove(index)}
                        >
                          × Remove
                        </button>
                      )}
                    </div>

                    <input
                      className={styles.input}
                      placeholder="Package name"
                      aria-label={`Custom package ${index + 1} name`}
                      {...register(`custom_packages.${index}.package_name`)}
                    />

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      className={styles.input}
                      placeholder="0.00"
                      aria-label={`Custom package ${index + 1} price`}
                      {...register(`custom_packages.${index}.package_price`, {
                        setValueAs: (v) =>
                          v === "" || v === null || v === undefined
                            ? undefined
                            : Number(v),
                      })}
                      onKeyDown={(e) => {
                        if (["+", "-", "e", "E"].includes(e.key))
                          e.preventDefault();
                      }}
                    />
                  </div>
                ))}

                <button
                  type="button"
                  className={styles.addCustomBtn}
                  onClick={() =>
                    append({ package_name: "", package_price: undefined })
                  }
                >
                  <Plus size={14} />
                  Add custom package
                </button>
              </div>
            </section>
          </div>

          {/* ───────── Right column ───────── */}
          <div className={styles.column}>
            <section className={styles.card}>
              <h2 className={styles.cardTitle}>Quote details</h2>

              <div className={styles.fieldGroup}>
                <div>
                  <Label htmlFor="quote-brand">Business brand</Label>
                  <select
                    id="quote-brand"
                    className={inp(!!errors.mast_invoice_brand_id)}
                    value={brandId ?? ""}
                    onChange={(e) => {
                      brandTouchedRef.current = true;
                      setValue(
                        "mast_invoice_brand_id",
                        Number(e.target.value),
                        {
                          shouldValidate: true,
                          shouldDirty: true,
                        },
                      );
                    }}
                  >
                    {!brandId && <option value="">Select brand…</option>}
                    {(brands || []).map((b: any) => (
                      <option key={b.id} value={b.id}>
                        {b.brand_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div
                    className={styles.serviceRow}
                    role="group"
                    aria-label="Service type"
                  >
                    {(serviceTypes || []).map((s: any) => (
                      <button
                        key={s.service_id}
                        type="button"
                        aria-pressed={serviceId === s.service_id}
                        className={`${styles.serviceBtn} ${serviceId === s.service_id
                            ? styles.serviceBtnActive
                            : ""
                          }`}
                        onClick={() => handleServiceChange(s.service_id)}
                      >
                        {s.service_name}
                      </button>
                    ))}
                  </div>
                  <FieldError message={errors.appt_service_id?.message} />
                </div>

                <div className={styles.twoFields}>
                  <div>
                    <Label htmlFor="quote-year">Year (optional)</Label>
                    <input
                      id="quote-year"
                      className={inp(!!errors.appt_car_year)}
                      placeholder={String(new Date().getFullYear())}
                      inputMode="numeric"
                      maxLength={4}
                      {...register("appt_car_year")}
                    />
                    <FieldError message={errors.appt_car_year?.message} />
                  </div>

                  <div>
                    <Label htmlFor="quote-tier">Pricing tier</Label>
                    <select
                      id="quote-tier"
                      className={styles.input}
                      value={tierId ?? -1}
                      onChange={(e) =>
                        setValue("mast_price_tier_id", Number(e.target.value), {
                          shouldDirty: true,
                        })
                      }
                    >
                      <option value={-1}>No pricing tier</option>
                      {(tiers || []).map((t: any) => (
                        <option key={t.id} value={t.id}>
                          {t.tier_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <Label htmlFor="quote-make">Make (optional)</Label>
                  <SearchSelect
                    id="quote-make"
                    value={makeId}
                    options={makeOptions}
                    loading={loadingMakes}
                    placeholder={loadingMakes ? "Loading…" : "Search makes…"}
                    onChange={(value) => {
                      setValue("appt_make_id", value, { shouldDirty: true });
                      setValue("appt_model_id", undefined, {
                        shouldDirty: true,
                      }); // model depends on make
                    }}
                  />
                </div>

                <div>
                  <Label htmlFor="quote-model">Model (optional)</Label>
                  <SearchSelect
                    id="quote-model"
                    value={modelId}
                    options={modelOptions}
                    loading={loadingModels}
                    disabled={!makeId}
                    placeholder={
                      !makeId
                        ? "Pick a Make first"
                        : loadingModels
                          ? "Loading…"
                          : "Search models…"
                    }
                    onChange={(value) =>
                      setValue("appt_model_id", value, { shouldDirty: true })
                    }
                  />
                </div>

                <div>
                  <Label htmlFor="quote-plate">
                    Licence plate / VIN (optional)
                  </Label>
                  <input
                    id="quote-plate"
                    className={inp(!!errors.car_plate_no)}
                    placeholder="Plate number or VIN"
                    {...register("car_plate_no")}
                  />
                  <FieldError message={errors.car_plate_no?.message} />
                </div>
              </div>
            </section>

            <section className={styles.card}>
              <h2 className={`${styles.cardTitle}`}>Quote summary</h2>
              {summary.lines.length > 0 ? (
                <ul className={`${styles.lineItems} border-0`}>
                  {summary.lines.map((l) => (
                    <li key={l.key} className={styles.lineItem}>
                      <span className={styles.lineName}>{l.name}</span>
                      <span className={styles.linePrice}>
                        {formatMoney(l.price)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.hint}></p>
              )}
              <div className={styles.discountRow}>
                <label
                  className={styles.discountLabel}
                  htmlFor="quote-discount-type"
                >
                  Discount
                </label>
                <select
                  id="quote-discount-type"
                  className={styles.discountSelect}
                  value={discountType}
                  onChange={(e) => {
                    const next = e.target.value as "PERCENTAGE" | "FIXED";

                    setValue("discount_type", next, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });

                    // switching to % with a value above 100: cap it
                    if (next === "PERCENTAGE" && (Number(discountValue) || 0) > 100) {
                      setValue("discount_value", 100, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                  }}
                >
                  <option value="PERCENTAGE">%</option>
                  <option value="FIXED">$</option>
                </select>

                <input
                  type="number"
                  min="0"
                  max={discountType === "PERCENTAGE" ? 100 : undefined}
                  step="0.01"
                  inputMode="decimal"
                  aria-label="Discount value"
                  className={`${styles.discountInput} ${errors.discount_value ? styles.inputError : ""
                    }`}
                  {...register("discount_value", {
                    setValueAs: (v) =>
                      v === "" || v === null || v === undefined
                        ? undefined
                        : Number(v),
                  })}
                  onChange={(e) => {
                    let value = e.target.value;

                    if (discountType === "PERCENTAGE" && Number(value) > 100) {
                      value = "100";
                    }

                    setValue(
                      "discount_value",
                      value === "" ? undefined : Number(value),
                      { shouldValidate: true },
                    );
                  }}
                  onKeyDown={(e) => {
                    if (["+", "-", "e", "E"].includes(e.key)) {
                      e.preventDefault();
                    }
                  }}
                />
              </div>
              <FieldError message={errors.discount_value?.message} />

              <dl className={styles.summaryList}>
                <div className={styles.summaryRow}>
                  <dt>Subtotal</dt>
                  <dd>{formatMoney(summary.subtotal)}</dd>
                </div>

                {summary.discount > 0 && (
                  <div className={styles.summaryRow}>
                    <dt>Discount</dt>
                    <dd>−{formatMoney(summary.discount)}</dd>
                  </div>
                )}

                <div className={styles.summaryRow}>
                  <dt>GST ({GST_RATE * 100}%)</dt>
                  <dd>{formatMoney(summary.gst)}</dd>
                </div>
              </dl>

              <div className={styles.totalRow}>
                <span>Total</span>
                <strong>{formatMoney(summary.total)}</strong>
              </div>
            </section>
          </div>
        </div>
      </form>
    </div>
  );
}
