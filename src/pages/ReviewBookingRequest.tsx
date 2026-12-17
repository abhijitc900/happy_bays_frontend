import { useEffect, useRef, useState } from "react";
import { useForm, Controller, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertTriangle,
  ChevronLeft,
  ClipboardList,
  MessageSquare,
  StickyNote,
} from "lucide-react";
import styles from "../pages/appointment/form.module.css";

import { useAppointmentOptions } from "../hooks/useAppointmentOptions";
import PackageSelector from "../pages/appointment/PackageSelector";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import PageLoader from "../components/loader/PageLoader";
import { getFirstErrorMessage } from "../utils/helper";
import { apiCallWithToken } from "../axios/apiCall";
// --- Zod Schema ---
const schema = z.object({
  appt_service_id: z.number().min(1, "Service is required"),
  customer_name: z.string().min(2, "Name is required"),
  customer_phone: z
    .string()
    .min(10, "Enter a valid phone number.")
    .max(15, "Phone number cannot exceed 15 characters.")
    .regex(
      /^[\d\s()+-]+$/,
      "Allowed formats: 4033705050, 403-370-5050, (403) 370-5050, +1 403 370 5050",
    ),
  appointment_date: z.string().min(1, "Date is required"),
  mast_invoice_brand_id: z.number().optional(),
  customer_email: z.string().email().optional().or(z.literal("")),
  appt_car_year: z.string().optional(),
  appt_make_id: z.number().optional(),
  appt_model_id: z.number().optional(),
  mast_price_tier_id: z.number().optional(),
  appointment_drop_time: z
    .string()
    .refine(
      (v) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(v),
      "Drop-off time is required",
    ),
  appointment_pickup_time: z
    .string()
    .refine(
      (v) => v === "" || /^([01]\d|2[0-3]):([0-5]\d)$/.test(v),
      "Invalid pick-up time",
    )
    .optional(),
  appt_status: z.number(),
  comment: z.string().optional(),
  base_packages: z.array(z.number()).optional(),
  addon_packages: z.array(z.number()).optional(),
  custom_packages: z
    .array(
      z.object({
        package_name: z.string(),
        package_price: z.number(),
      }),
    )
    .optional(),
  is_send_message: z.union([z.literal(0), z.literal(1)]).optional(),
  customer_notes: z.string().optional(),
  highlight_comment: z.union([z.literal(0), z.literal(1)]).optional(),
  show_note: z.union([z.literal(0), z.literal(1)]).optional(),
  customer_id: z.number().nullable().optional(),
});

type FormData = z.infer<typeof schema>;

const STATUSES = [
  { id: 1, name: "Pending" },
  { id: 3, name: "Completed" },
  { id: 4, name: "Cancelled" },
];

// --- Helpers ---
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

const formatDateForApi = (date: string) => {
  if (!date) return "";
  const [y, m, d] = date.split("-");
  return `${d}-${m}-${y}`;
};

const parseApiTime = (time?: string) => {
  if (!time) return "";
  return time.split(":").slice(0, 2).join(":");
};

const formatDisplayTime = (hour: string, minute: string) => {
  if (!hour || !minute) return "--:--";
  const [h, period] = hour.split(" ");
  return `${h}:${minute} ${period}`;
};

const formatTimeForApi = (hour: string, minute: string) => {
  if (!hour || !minute) return "";
  const [hourValue, period] = hour.split(" ");
  let hour24 = Number(hourValue);
  if (period === "AM") {
    if (hour24 === 12) hour24 = 0;
  } else if (period === "PM") {
    if (hour24 !== 12) hour24 += 12;
  }
  return `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};
const splitTime = (time?: string | null) => {
  if (!time) return { hour: "", minute: "" };
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  return {
    hour: `${h % 12 || 12} ${period}`,
    minute: String(m || 0).padStart(2, "0"),
  };
};

// "28-11-2026" ya "2026-11-28" -> "2026-11-28" (date input ke liye)
const toInputDate = (d?: string) => {
  if (!d) return "";
  return /^\d{2}-\d{2}-\d{4}$/.test(d) ? d.split("-").reverse().join("-") : d;
};

const convertTo24Hour = (time: string): number => {
  const [hour, period] = time.split(" ");
  let h = Number(hour);
  if (period === "AM") {
    if (h === 12) h = 0;
  } else {
    if (h !== 12) h += 12;
  }
  return h;
};

interface Props {
  mode?: "add" | "edit";
  appointmentId?: number;
  defaultValues?: Partial<FormData>;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export default function EditAppointment({
  defaultValues,
  onSuccess,
  onCancel,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
   useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, []);


  const searchedPhoneRef = useRef<string | null>(null);
  const searchSeqRef = useRef(0);
  const { day, month, year, requestId, appointmentId, mode } =
    location.state || {};
  const isView = mode === "view";
  // const isEdit = mode === "edit" || true; // Force edit mode for this component

  const today =
    day && month !== undefined && year
      ? `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      : new Date().toISOString().split("T")[0];

  const [phone, setPhone] = useState("");
  const [allSlots, setAllSlots] = useState({ hours: [], minutes: [] });
  const [findingSlots, setFindingSlot] = useState(false);
  const [loading, setLoading] = useState(false);
  const [brandAuto, setBrandAuto] = useState(false); // Assuming manual brand selection for edit
  const [appointment, setAppointment] = useState({
    appt_id: null,
    appt_code: null,
  });

  const [dropHour, setDropHour] = useState("");
  const [dropMinute, setDropMinute] = useState("");
  const [pickupHour, setPickupHour] = useState("");
  const [pickupMinute, setPickupMinute] = useState("");

  const [matches, setMatches] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<
    number | "new" | null
  >(null);
  const [autoSelected, setAutoSelected] = useState(false);
  const [originalVehicle, setOriginalVehicle] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    reset,
    clearErrors,
    getValues,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: {
      is_send_message: 1,
      appt_service_id: 1,
      mast_price_tier_id: -1,
      appt_car_year: "",
      appointment_date: today,
      appointment_drop_time: "",
      appt_status: 1,
      base_packages: [],
      addon_packages: [],
      custom_packages: [{ package_name: "", package_price: 0 }],
      customer_notes: "",
      highlight_comment: 0,
      show_note: 0,
      ...defaultValues,
    },
  });

  // Sync Time Selectors with Form Data
  useEffect(() => {
    if (!dropHour || !dropMinute) return;
    setValue("appointment_drop_time", formatTimeForApi(dropHour, dropMinute), {
      shouldDirty: true,
    });
    clearErrors("appointment_drop_time");
  }, [dropHour, dropMinute, setValue, clearErrors]);

  useEffect(() => {
    if (!pickupHour || !pickupMinute) return;
    setValue(
      "appointment_pickup_time",
      formatTimeForApi(pickupHour, pickupMinute),
    );
    clearErrors("appointment_pickup_time");
  }, [pickupHour, pickupMinute, setValue, clearErrors]);

  const { fields, append, remove } = useFieldArray({
    control,
    name: "custom_packages",
  });

  const serviceId = watch("appt_service_id");
  const appointmentDate = watch("appointment_date");
  const makeId = watch("appt_make_id");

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

  const baseIds = watch("base_packages") || [];
  const addonIds = watch("addon_packages") || [];
  const customPackages = watch("custom_packages") || [];
  const phoneRegister = register("customer_phone");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Calculate Subtotal
  const allBasePackages = basePackages.flatMap((group: any) => group.items);
  const allAddonPackages = addonPackages.flatMap((group: any) => group.items);
  const baseSubtotal = allBasePackages
    .filter((pkg: any) => baseIds.includes(pkg.id))
    .reduce((sum: number, pkg: any) => sum + Number(pkg.price), 0);
  const addonSubtotal = allAddonPackages
    .filter((pkg: any) => addonIds.includes(pkg.id))
    .reduce((sum: number, pkg: any) => sum + Number(pkg.price), 0);
  const customSubtotal = customPackages.reduce(
    (sum: number, pkg: any) => sum + Number(pkg.package_price || 0),
    0,
  );
  const totalSubtotal = baseSubtotal + addonSubtotal + customSubtotal;

  const getLastVehicle = (d: any) => {
    if (!d) return "No vehicle";
    const make = makes.find(
      (m: any) => m.make_id === d.appt_make_id,
    )?.make_name;
    return [d.appt_car_year, make].filter(Boolean).join(" ") || "No vehicle";
  };
  const toLookupPhone = (raw: string) => {
    const digits = raw.replace(/\D/g, "");
    return digits.length === 11 && digits.startsWith("1")
      ? digits.slice(1)
      : digits;
  };
  const applyCustomer = (c: any, auto = false) => {
    setSelectedCustomerId(c.customer_id);
    setAutoSelected(auto);
    setValue("customer_id", c.customer_id, { shouldDirty: true });
    setValue("customer_name", c.customer_name, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("customer_email", c.customer_email || "", { shouldDirty: true });
    // setValue("customer_notes", c.customer_notes ?? "", { shouldDirty: true });
    // setValue("highlight_comment", c.highlight_comment ? 1 : 0, {
    //   shouldDirty: true,
    // });
  };
  const fetchMatchesByPhone = async (
    rawPhone: string,
    currentCustomerId?: number | null,
  ) => {
    const digits = toLookupPhone(rawPhone);
    if (digits.length < 10) {
      setMatches([]);
      setSelectedCustomerId(null);
      setAutoSelected(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    try {
      const res = await apiCallWithToken({
        url: `/customers/find-by-phone/${encodeURIComponent(digits)}`,
      });
      if (seq !== searchSeqRef.current) return;

      const list: any[] = res.success
        ? Array.isArray(res.data)
          ? res.data
          : res.data
            ? [res.data]
            : []
        : [];

      setMatches(list);
      const currentId = currentCustomerId ?? getValues("customer_id");
      const existing = list.find((c) => c.customer_id === currentId);

      if (existing) {
        setSelectedCustomerId(existing.customer_id);
        setAutoSelected(false);
      } else if (list.length === 1) {
        applyCustomer(list[0], true); // ek hi mila to auto-select
      } else {
        setSelectedCustomerId(null);
        setAutoSelected(false);
      }
    } catch (error) {
      console.error("Customer lookup failed:", error);
    }
  };
  // Fetch Time Slots
  useEffect(() => {
    (async () => {
      try {
        setFindingSlot(true);
        const res = await apiCallWithToken({ url: "/appointment-time-slots" });
        if (res.success) {
          setAllSlots(res.data || { hours: [], minutes: [] });
        }
      } catch (error) {
        console.error(error);
      } finally {
        setFindingSlot(false);
      }
    })();
  }, []);

  // Fetch Appointment Data for Edit (The Core Fix)
  // Request id se request data lao aur form prefill karo
  useEffect(() => {
    if (!requestId) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const res = await apiCallWithToken({
          url: `/website-appointment-requests/${requestId}`,
        });
        if (!res.success) {
          toast.error(res.message || "Failed to load request");
          return;
        }
        if (cancelled) return;

        const r = res.data;
        console.log("request:", r); // keys check karne ke liye

        const rd = r.request_data || {};
        const pkgId = (p: any) =>
          Number(p?.mast_package_id ?? p?.package_id ?? p?.id);

        const vehicle = [r.vehicle_year, r.vehicle_make, r.vehicle_model]
          .filter(Boolean)
          .join(" ");
        setOriginalVehicle(vehicle || null);

        const custom = (rd.custom_packages || []).map((p: any) => ({
          package_name: p.package_name || p.pck_name || "",
          package_price: Number(p.package_price ?? p.pck_cost) || 0,
        }));

        reset({
          is_send_message: 1,
          appt_service_id: Number(r.service_id),
          mast_invoice_brand_id: r.service?.default_brand?.id ?? undefined,
          customer_name: r.customer_name || "",
          customer_phone: r.customer_phone || "",
          customer_email: r.customer_email || "",
          appt_car_year: r.vehicle_year ? String(r.vehicle_year) : "",
          appt_make_id: undefined,
          appt_model_id: undefined,
          mast_price_tier_id: -1,
          appointment_date: r.appointment_date || today,
          appointment_drop_time: "",
          appointment_pickup_time: "",
          appt_status: 1,
          comment: r.comment ?? "",
          base_packages: (rd.base_packages || []).map(pkgId).filter(Boolean),
          addon_packages: (rd.coating_packages || [])
            .map(pkgId)
            .filter(Boolean),
          custom_packages: custom.length
            ? custom
            : [{ package_name: "", package_price: 0 }],
          customer_notes: "",
          highlight_comment: 0,
          show_note: 0,
          customer_id: null,
        });

        // customer list: phone se API call
        setPhone(r.customer_phone || "");
        searchedPhoneRef.current = toLookupPhone(r.customer_phone || "");
        await fetchMatchesByPhone(r.customer_phone || "", null);
      } catch (error) {
        toast.error(getFirstErrorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [requestId]);
  useEffect(() => {
    if (!appointmentId) return;
    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const res = await apiCallWithToken({
          url: `/appointments/${appointmentId}`, // endpoint check kar lena
        });
        if (cancelled) return;
        if (!res.success) {
          toast.error(res.message || "Failed to load appointment");
          return;
        }

        const a = res.data?.appointment ?? res.data;
        console.log("appointment:", a);

        const ids = (list: any[]) =>
          (list || [])
            .map((p) => Number(p?.mast_package_id ?? p?.package_id ?? p?.id))
            .filter(Boolean);

        const drop = splitTime(a.appointment_drop_time);
        const pick = splitTime(a.appointment_pickup_time);
        setDropHour(drop.hour);
        setDropMinute(drop.minute);
        setPickupHour(pick.hour);
        setPickupMinute(pick.minute);
        setAppointment({ appt_id: a.appt_id, appt_code: a.appt_code });

        reset({
          appt_service_id: Number(a.appt_service_id ?? a.service_id),
          mast_invoice_brand_id: a.mast_invoice_brand_id ?? undefined,
          customer_id: a.customer_id ?? null,
          customer_name: a.customer_name ?? a.customer?.customer_name ?? "",
          customer_phone: a.customer_phone ?? a.customer?.customer_phone ?? "",
          customer_email: a.customer_email ?? a.customer?.customer_email ?? "",
          appt_car_year: a.appt_car_year ? String(a.appt_car_year) : "",
          appt_make_id: a.appt_make_id || undefined,
          appt_model_id: a.appt_model_id || undefined,
          mast_price_tier_id: a.mast_price_tier_id ?? -1,
          appointment_date: toInputDate(a.appointment_date),
          appointment_drop_time: parseApiTime(a.appointment_drop_time),
          appointment_pickup_time: parseApiTime(a.appointment_pickup_time),
          appt_status: Number(a.appt_status ?? 1),
          comment: a.comment ?? "",
          base_packages: ids(a.base_packages),
          addon_packages: ids(a.addon_packages),
          custom_packages: a.custom_packages?.length
            ? a.custom_packages.map((p: any) => ({
                package_name: p.package_name || p.pck_name || "",
                package_price: Number(p.package_price ?? p.pck_cost) || 0,
              }))
            : [{ package_name: "", package_price: 0 }],
          is_send_message: a.is_send_message ? 1 : 0,
          customer_notes: a.customer_notes ?? a.customer?.customer_notes ?? "",
          highlight_comment: a.highlight_comment ? 1 : 0,
          show_note: a.show_note ? 1 : 0,
        });
      } catch (e) {
        toast.error(getFirstErrorMessage(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [appointmentId]);
  const onSubmit = async (data: FormData) => {
    const payload = {
      customer_id: data.customer_id ?? null,
      appt_service_id: data.appt_service_id,
      mast_invoice_brand_id: data.mast_invoice_brand_id,
      customer_name: data.customer_name,
      customer_phone: data.customer_phone,
      customer_email: data.customer_email,
      appt_car_year: data.appt_car_year,
      appt_make_id:
        data.appt_make_id && data.appt_make_id > 0 ? data.appt_make_id : null,
      appt_model_id:
        data.appt_model_id && data.appt_model_id > 0
          ? data.appt_model_id
          : null,
      mast_price_tier_id:
        data.mast_price_tier_id === -1 ? null : data.mast_price_tier_id,
      appointment_date: formatDateForApi(data.appointment_date),
      appointment_drop_time: data.appointment_drop_time,
      appointment_pickup_time: data.appointment_pickup_time || null,
      appt_status: data.appt_status,
      comment: data.comment ?? "",
      base_packages: (data.base_packages ?? []).map((id) => ({
        mast_package_id: id,
      })),
      addon_packages: (data.addon_packages ?? []).map((id) => ({
        mast_package_id: id,
      })),
      custom_packages: (data.custom_packages ?? [])
        .filter((pkg) => pkg.package_name?.trim() !== "")
        .map((pkg) => ({
          package_name: pkg.package_name.trim(),
          package_price: Number(pkg.package_price) || 0,
        })),
      is_send_message: data.is_send_message ?? 1,
      customer_notes: data.customer_notes ?? "",
      highlight_comment: data.highlight_comment ?? 0,
      show_note: data.show_note ?? 1,
    };

    try {
      setLoading(true);
      const res = await apiCallWithToken({
        url: "appointments",
        method: "POST",
        data: { ...payload, appointment_request_id: requestId },
      });

      if (!res.success) {
        toast.error("Failed to save appointment");
        return;
      }
      toast.success(res.message || "Appointment updated successfully");
      if (onSuccess) onSuccess();
      else navigate(`/appointment-details?date=${data.appointment_date}`);
    } catch (e) {
      toast.error(getFirstErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  // Dummy search logic for new phone number typed in edit mode
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    phoneRegister.onChange(e);
    const value = e.target.value;
    setPhone(value);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    // phone badla to purana customer hata do
    setValue("customer_id", null, { shouldDirty: true });
    setSelectedCustomerId(null);
    setAutoSelected(false);

    // 10 digit se kam: box hide, pending response ignore
    if (toLookupPhone(value).length < 10) {
      searchSeqRef.current++;
      setMatches([]);
      return;
    }

    debounceRef.current = setTimeout(() => {
      fetchMatchesByPhone(value, null);
    }, 400);
  };
  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );
  const handleCreateNewCustomer = () => {
    setSelectedCustomerId("new");
    setAutoSelected(false);

    setValue("customer_id", null, { shouldDirty: true });
    setValue("customer_name", "", { shouldDirty: true });
    setValue("customer_email", "", { shouldDirty: true });
    setValue("customer_notes", "", { shouldDirty: true });
    setValue("highlight_comment", 0, { shouldDirty: true });
  };

  return (
    <div className={styles.page}>
      <PageLoader loading={loading} />

      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <button
            className={styles.backBtn}
            type="button"
            onClick={() => navigate(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <h1 className={styles.title}>Review Booking Request</h1>
        </div>
        <div className={styles.headerRight}>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={() => navigate(-1)}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.createBtn}
            onClick={handleSubmit(onSubmit)}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Saving…" : "Create Appointment"}
          </button>
        </div>
      </div>

      <form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
        {/* Service Type + Invoice Brand */}
        <div className={styles.card}>
          <div className={styles.serviceRow}>
            <div className="flex-fill">
              <Label required>SERVICE TYPE</Label>
              <div className={styles.serviceTypes}>
                {serviceTypes.map((s: any) => (
                  <button
                    key={s.service_id}
                    type="button"
                    className={`${styles.serviceBtn} ${serviceId === s.service_id ? styles.serviceBtnActive : ""}`}
                    onClick={() => {
                      setValue("appt_service_id", s.service_id, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                      setValue("base_packages", []);
                      setValue("addon_packages", []);
                      // setValue("custom_packages", [
                      //   { package_name: "", package_price: 0 },
                      // ]);
                    }}
                  >
                    {s.service_name}
                  </button>
                ))}
              </div>
              <FieldError message={errors.appt_service_id?.message} />
            </div>

            <div className={styles.brandWrap}>
              <h4>
                INVOICE BRAND{" "}
                {brandAuto && <span className={styles.autoBadge}>AUTO</span>}
              </h4>
              <select
                className={inp(!!errors.mast_invoice_brand_id)}
                {...register("mast_invoice_brand_id", { valueAsNumber: true })}
                onChange={(e) => {
                  setBrandAuto(false);
                  setValue("mast_invoice_brand_id", Number(e.target.value), {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                }}
              >
                {brands.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.brand_name}
                  </option>
                ))}
              </select>
              <p className={styles.resetText}>Reset to auto</p>
              <FieldError message={errors.mast_invoice_brand_id?.message} />
            </div>
          </div>
        </div>

        {/* Customer + Vehicle */}
        <div className={styles.twoCol}>
          {/* Customer Card */}
          <div className={styles.card}>
            <h4>CUSTOMER</h4>
            <div className={styles.fieldGroup}>
              <div>
                <Label required>PHONE</Label>
                <input
                  className={inp(!!errors.customer_phone)}
                  placeholder="4031234567"
                  {...phoneRegister}
                  onChange={handlePhoneChange}
                />
                <FieldError message={errors.customer_phone?.message} />

                {/* Customer Found Card from Image */}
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
                        className={`${styles.matchItem} ${selectedCustomerId === c.customer_id ? styles.matchItemActive : ""}`}
                        // onClick={() => {
                        //   setSelectedCustomerId(c.customer_id);
                        //   setValue("customer_id", c.customer_id);
                        //   setValue("customer_name", c.customer_name);
                        //   setValue("customer_email", c.customer_email || "");
                        //   setValue("customer_notes", c.customer_notes ?? "");
                        //   setValue(
                        //     "highlight_comment",
                        //     c.highlight_comment ? 1 : 0,
                        //   );
                        // }}
                        onClick={() => applyCustomer(c)}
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
                            {c.last_appointment?.appointment_date ?? "No visit"}
                          </b>
                          <span className={styles.matchGap} />
                          Last vehicle:{" "}
                          <b>{getLastVehicle(c.last_appointment)}</b>
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      className={`${styles.matchNew} ${
                        selectedCustomerId === "new"
                          ? styles.matchNewActive
                          : ""
                      }`}
                      onClick={handleCreateNewCustomer}
                    >
                      + Create New Customer with this phone number
                    </button>
                  </div>
                )}
              </div>

              <div>
                <Label required>NAME</Label>
                <input
                  className={inp(!!errors.customer_name)}
                  placeholder="Full name"
                  {...register("customer_name")}
                />
                <FieldError message={errors.customer_name?.message} />
              </div>

              <div>
                <Label>EMAIL</Label>
                <input
                  className={inp(!!errors.customer_email)}
                  type="email"
                  placeholder="email@example.com"
                  {...register("customer_email")}
                />
                <FieldError message={errors.customer_email?.message} />
              </div>

              <div>
                <div className="d-flex justify-content-between">
                  <Label>Customer Notes</Label>
                  <Label>Internal · carries forward</Label>
                </div>
                <textarea
                  className={styles.input}
                  placeholder="Preferences or reminders that apply to every visit…"
                  {...register("customer_notes")}
                ></textarea>
                <label className={styles.highlightcalendarcheck}>
                  <input
                    type="checkbox"
                    checked={watch("highlight_comment") === 1}
                    onChange={(e) =>
                      setValue("highlight_comment", e.target.checked ? 1 : 0, {
                        shouldDirty: true,
                      })
                    }
                  />
                  <span>Highlight on Calendar</span>
                </label>
              </div>
            </div>
          </div>

          {/* Vehicle Card */}
          <div className={styles.card}>
            <h4>VEHICLE</h4>

            {/* Hardcoded reference box for Edit Mode (Optional based on your image) */}
            <div
            // style={{
            //   background: "#fef3c7",
            //   border: "1px solid #fde68a",
            //   padding: "12px",
            //   borderRadius: "6px",
            //   marginBottom: "16px",
            // }}
            >
              {/* <StickyNote /> */}
              {originalVehicle && (
                <div className={styles.vehicleinfo}>
                  <StickyNote className={styles.vehicleinfoicon} size={14} />
                  <div className={styles.vehicleinfocontent}>
                    <h3>CUSTOMER-ENTERED VEHICLE INFORMATION</h3>
                    <h4>{originalVehicle}</h4>
                    <p>
                      Use this reference to select the standardized vehicle
                      details below.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className={styles.fieldGroup}>
              <div>
                <Label>YEAR</Label>
                <input
                  className={inp(!!errors.appt_car_year)}
                  placeholder="2026"
                  {...register("appt_car_year")}
                />
              </div>

              <div>
                <Label>MAKE</Label>
                <select
                  className={inp(!!errors.appt_make_id)}
                  value={makeId ?? 0}
                  disabled={loadingMakes}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    setValue("appt_make_id", value || undefined, {
                      shouldDirty: true,
                    });
                    setValue("appt_model_id", undefined, { shouldDirty: true });
                  }}
                >
                  <option value={0}>
                    {loadingMakes ? "Loading…" : "Type to search makes..."}
                  </option>
                  {makes.map((m: any) => (
                    <option key={m.make_id} value={m.make_id}>
                      {m.make_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>MODEL</Label>
                <select
                  className={inp(!!errors.appt_model_id)}
                  value={watch("appt_model_id") ?? 0}
                  disabled={!makeId || loadingModels}
                  onChange={(e) =>
                    setValue(
                      "appt_model_id",
                      Number(e.target.value) || undefined,
                      { shouldDirty: true },
                    )
                  }
                >
                  <option value={0}>
                    {loadingModels
                      ? "Loading…"
                      : !makeId
                        ? "Pick a Make first"
                        : "Type to search models..."}
                  </option>
                  {models.map((m: any) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.model_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>PRICING TIER</Label>
                <select
                  className={inp(!!errors.mast_price_tier_id)}
                  {...register("mast_price_tier_id", {
                    setValueAs: (v) => (v === "" ? undefined : Number(v)),
                  })}
                >
                  <option value={-1}>No Pricing Tier</option>
                  {tiers.map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.tier_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Packages + Scheduling */}
        <div className={styles.twoCol}>
          {/* Packages Card */}
          <div className={styles.card}>
            <h4>PACKAGES</h4>
            <div className={styles.fieldGroup}>
              <div>
                <Label>BASE PACKAGES (PICK ONE OR MORE)</Label>
                <Controller
                  name="base_packages"
                  control={control}
                  render={({ field }) => (
                    <PackageSelector
                      value={field.value || []}
                      onChange={field.onChange}
                      options={basePackages}
                      placeholder="Search packages..."
                    />
                  )}
                />
              </div>
              <div>
                <Label>ADD-ON PACKAGES</Label>
                <Controller
                  name="addon_packages"
                  control={control}
                  render={({ field }) => (
                    <PackageSelector
                      value={field.value || []}
                      onChange={field.onChange}
                      options={addonPackages}
                      placeholder="Select add-ons..."
                      showCheckbox
                    />
                  )}
                />
                {totalSubtotal > 0 && (
                  <div className={styles.packageSubtotal}>
                    <p>Subtotal (before GST)</p>
                    <strong>${totalSubtotal?.toFixed(2)}</strong>
                  </div>
                )}
              </div>

              <div>
                {fields.map((field, index) => {
                  const priceReg = register(
                    `custom_packages.${index}.package_price`,
                    {
                      setValueAs: (v) => (v === "" ? 0 : Number(v)),
                    },
                  );
                  return (
                    <div key={field.id} style={{ paddingBottom: "10px" }}>
                      {index > 0 && (
                        <div
                          style={{
                            borderTop: "1px dashed #ddd",
                            marginBottom: 20,
                          }}
                        />
                      )}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 6,
                        }}
                      >
                        <Label>
                          CUSTOM PACKAGE {index > 0 && index + 1} NAME
                        </Label>
                        {fields?.length > 1 && (
                          <button
                            type="button"
                            onClick={() => remove(index)}
                            className={styles.removeBtn}
                          >
                            × Remove
                          </button>
                        )}
                      </div>
                      <input
                        className={inp(false)}
                        placeholder="e.g. 8 Year Ceramic Coating"
                        {...register(`custom_packages.${index}.package_name`)}
                      />
                      <div style={{ marginTop: 12 }}>
                        <Label>Custom Package Price</Label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className={inp(false)}
                          // {...register(
                          //   `custom_packages.${index}.package_price`,
                          //   {
                          //     setValueAs: (v) => (v === "" ? 0 : Number(v)),
                          //   },
                          // )}
                          {...priceReg}
          onKeyDown={(e) => {
            // khali input me pehla character 0 nahi chalega
            if (e.key === "0" && e.currentTarget.value === "") {
              e.preventDefault();
            }
          }}
          onChange={(e) => {
            // paste ya "05" jaisi value: shuruwat ke zero hata do
            const cleaned = e.target.value.replace(/^0+/, "");
            if (cleaned !== e.target.value) e.target.value = cleaned;
            priceReg.onChange(e);
          }}
                        />
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  className={styles.addCustomBtn}
                  onClick={() => append({ package_name: "", package_price: 0 })}
                >
                  + Add custom package
                </button>
              </div>
            </div>
          </div>

          {/* Scheduling Card */}
          <div className={styles.card}>
            <Label>SCHEDULING</Label>
            <div className={styles.fieldGroup}>
              <div>
                <Label required>DATE</Label>
                <input
                  type="date"
                  className={inp(!!errors.appointment_date)}
                  {...register("appointment_date")}
                />
                <FieldError message={errors.appointment_date?.message} />
              </div>

              <div>
                <Label required>DROP-OFF TIME</Label>
                <div className={styles.timeRow}>
                  <select
                    className={inp(false)}
                    value={dropHour}
                    onChange={(e) => {
                      setDropHour(e.target.value);
                      setDropMinute("00"); // hour chunte hi minute 00
                    }}
                  >
                    <option value="" hidden>
                      Select Time
                    </option>
                    {allSlots?.hours?.map((h: any) => (
                      <option key={h.value} value={h.label}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                  <span>:</span>

                  <select
                    className={`${inp(false)} disabled:cursor-not-allowed disabled:opacity-60 disabled:bg-gray-100`}
                    value={dropMinute}
                    disabled={!dropHour}
                    onChange={(e) => setDropMinute(e.target.value)}
                    style={
                      !dropHour
                        ? { cursor: "not-allowed", opacity: 0.6 }
                        : undefined
                    }
                  >
                    <option value="" disabled>
                      Minutes
                    </option>
                    {allSlots?.minutes?.map((m: any) => (
                      <option key={m.value} value={m.value}>
                        {m.value}
                      </option>
                    ))}
                  </select>
                </div>
                {dropHour && dropMinute && (
                  <span className={styles.timeBadge}>
                    Drop-off: {formatDisplayTime(dropHour, dropMinute)}
                  </span>
                )}
                <FieldError message={errors.appointment_drop_time?.message} />
              </div>

              <div>
                <Label>PICK-UP TIME</Label>
                <div className={styles.timeRow}>
                  <select
                    className={inp(false)}
                    value={pickupHour}
                    onChange={(e) => setPickupHour(e.target.value)}
                  >
                    <option value="" hidden>
                      Select Time
                    </option>
                    {allSlots?.hours?.map((h: any) => (
                      <option key={h.value} value={h.label}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                  <span>:</span>
                  <select
                    className={inp(false)}
                    value={pickupMinute}
                    onChange={(e) => setPickupMinute(e.target.value)}
                  >
                    <option value="" disabled>
                      Minutes
                    </option>
                    {allSlots?.minutes?.map((m: any) => (
                      <option key={m.value} value={m.value}>
                        {m.value}
                      </option>
                    ))}
                  </select>
                </div>
                {pickupHour && pickupMinute && (
                  <span className={`${styles.timeBadge}`}>
                    Pick-up: {formatDisplayTime(pickupHour, pickupMinute)}
                  </span>
                )}
                <FieldError message={errors.appointment_pickup_time?.message} />
              </div>

              <div>
                <Label>STATUS</Label>
                <select
                  className={inp(!!errors.appt_status)}
                  {...register("appt_status", { valueAsNumber: true })}
                >
                  {STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label>Appointment Notes</Label>
                <textarea
                  className={`${inp(false)} ${styles.textarea}`}
                  placeholder="Notes for this appointment only..."
                  rows={3}
                  {...register("comment")}
                />
              </div>

              {/* Toggles from your screenshot */}
              <div className={styles.showcalendarbox}>
                <div className={styles.showcalendarbxinner}>
                  <div className={styles.showcalendericon}>
                    <AlertTriangle size={13} />
                  </div>
                  <div className="w-100">
                    <h5>Show as calendar reminder</h5>
                    <p>Internal only · shows a short note preview to staff</p>
                  </div>
                  <label className={styles.showcalendarcheckbox}>
                    <input
                      type="checkbox"
                      checked={Number(watch("show_note") ?? 1) === 1}
                      onChange={(e) =>
                        setValue("show_note", e.target.checked ? 1 : 0, {
                          shouldDirty: true,
                        })
                      }
                    />
                    <span>
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6 9 17l-5-5"></path>
                      </svg>
                    </span>
                  </label>
                </div>
              </div>

              <div
                className={`${styles.showcalendarbox} ${styles.sendconfirmation}`}
              >
                <div className={styles.showcalendarbxinner}>
                  <div className={styles.showcalendericon}>
                    <MessageSquare size={13} />
                  </div>
                  <div className="w-100">
                    <h5>Send confirmation message</h5>
                    <p>
                      Customer-facing · turn off for landlines or business
                      numbers
                    </p>
                  </div>
                  <label className={styles.showcalendarcheckbox}>
                    <input
                      type="checkbox"
                      checked={Number(watch("is_send_message") ?? 1) === 1}
                      onChange={(e) =>
                        setValue("is_send_message", e.target.checked ? 1 : 0, {
                          shouldDirty: true,
                        })
                      }
                    />
                    <span>
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M20 6 9 17l-5-5"></path>
                      </svg>
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
