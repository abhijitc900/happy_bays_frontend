import { useEffect, useRef, useState } from "react";
import { useForm, Controller, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChevronLeft } from "lucide-react";
import styles from "./form.module.css";
import { apiCallWithToken } from "../../axios/apiCall";
import { useAppointmentOptions } from "../../hooks/useAppointmentOptions";
import PackageSelector from "./PackageSelector";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import PageLoader from "../../components/loader/PageLoader";
import { getFirstErrorMessage, normalizePhone } from "../../utils/helper";
import CustomerNotes from "./CustomerNotes";

// Old Schema
// const schema = z.object({
//   appt_service_id: z.number().min(1, "Service is required"),
//   mast_invoice_brand_id: z.number().min(1, "Invoice brand is required"),
//   customer_name: z
//     .string()
//     .min(2, "Name is required")
//     .regex(/^[A-Za-z\s]+$/, "Only letters are allowed"),
//   customer_phone: z
//     .string()
//     .min(10, "Enter a valid phone number")
//     .regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
//   customer_email: z.string().email("Enter a valid email"),
//   appt_car_year: z.string().regex(/^\d{4}$/, "Enter a valid 4-digit year"),
//   appt_make_id: z.number().min(1, "Make is required"),
//   appt_model_id: z.number().min(1, "Model is required"),
//   mast_price_tier_id: z.number().min(1, "Pricing tier is required"),
//   appointment_date: z.string().min(1, "Date is required"),
//   appointment_drop_time: z
//     .string()
//     .refine(
//       (v) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(v),
//       "Drop-off time is required",
//     ),

//   appointment_pickup_time: z
//     .string()
//     .refine(
//       (v) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(v),
//       "Pick-up time is required",
//     ),
//   appt_status: z.number(),
//   comment: z.string().optional(),
//   base_packages: z.array(z.number()).min(1, "Pick at least one base package"),
//   addon_packages: z.array(z.number()).min(1, "Pick at least one addon package"),
//   custom_packages: z
//     .array(
//       z.object({
//         package_name: z.string().min(1, "Enter package name"),
//         package_price: z.number().min(1, "Enter package cost"),
//       }),
//     )
//     .min(1, "Please add at least one package"),
//   is_send_message: z.union([z.literal(0), z.literal(1)]).optional(),
// });

// New schema
const schema = z.object({
  appt_service_id: z.number().min(1, "Service is required"),

  customer_name: z
    .string()
    .min(2, "Name is required")
    .regex(/^[A-Za-z\s-]+$/, "Only letters, spaces, and hyphens are allowed"),

  // customer_phone: z
  //   .string()
  //   .min(10, "Enter a valid phone number")
  //   .regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),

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
});

type FormData = z.infer<typeof schema>;

const STATUSES = [
  { id: 1, name: "Pending" },
  // { id: 2, name: "Confirmed" },
  { id: 3, name: "Completed" },
  { id: 4, name: "Cancelled" },
];

const hourTo24 = (hour: string) => {
  if (!hour) return -1;

  const [h, period] = hour.split(" ");

  let hour24 = Number(h);

  if (period === "PM" && hour24 !== 12) hour24 += 12;
  if (period === "AM" && hour24 === 12) hour24 = 0;

  return hour24;
};

const parseApiTime = (time?: string) => {
  if (!time) return "";

  return time.split(":").slice(0, 2).join(":");
};

// Helpers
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

// Format date from yyyy-mm-dd → dd-mm-yyyy for API
const formatDateForApi = (date: string) => {
  if (!date) return "";
  const [y, m, d] = date.split("-");
  return `${d}-${m}-${y}`;
};

const formatDisplayTime = (hour: string, minute: string) => {
  if (!hour || !minute) return "--:--";
  const [h, period] = hour.split(" ");
  return `${h}:${minute} ${period}`;
};

// const formatTimeForApi = (hour: string, minute: string) => {
//   if (!hour || !minute) return "";
//   const [h, period] = hour.split(" ");

//   let hour24 = Number(h);

//   if (period === "PM" && hour24 !== 12) {
//     hour24 += 12;
//   }

//   if (period === "AM" && hour24 === 12) {
//     hour24 = 0;
//   }

//   return `${String(hour24).padStart(2, "0")}:${minute}`;
// };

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

// Props
interface Props {
  mode?: "add" | "edit";
  appointmentId?: number;
  defaultValues?: Partial<FormData>;
  onSuccess?: () => void;
  onCancel?: () => void;
}

// Component
export default function NewAppointment({
  // mode = "add",
  // appointmentId,
  defaultValues,
  onSuccess,
  onCancel,
}: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const searchedPhoneRef = useRef<string | null>(null);

  const { day, month, year, appointmentId, mode } = location.state || {};
  const isEdit = mode === "edit";
  const today =
    day && month !== undefined && year
      ? `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
      : new Date().toISOString().split("T")[0];
  const [phone, setPhone] = useState("");
  const [allSlots, setAllSlots] = useState({
    hours: [],
    minutes: [],
  });
  const [findingSlots, setFindingSlot] = useState(false);
  const [pickupSlots, setPickupSlots] = useState({
    hours: [],
    minutes: [],
  });

  const [dropSlots, setDropSlots] = useState({
    hours: [],
    minutes: [],
  });

  const [pickupMinutes, setPickupMinutes] = useState<string[]>([]);
  const [dropMinutes, setDropMinutes] = useState<string[]>([]);

  const [bookedPickupMinutes, setBookedPickupMinutes] = useState<string[]>([]);
  const [bookedDropMinutes, setBookedDropMinutes] = useState<string[]>([]);

  const [dropHour, setDropHour] = useState("7 AM");
  const [dropMinute, setDropMinute] = useState("");

  const [pickupHour, setPickupHour] = useState("");
  const [pickupMinute, setPickupMinute] = useState("");
  const [loading, setLoading] = useState(false);
  const [brandAuto, setBrandAuto] = useState(true);
  const [appointment, setAppointment] = useState({
    appt_id: null,
    appt_code: null,
  });
  const [customerNotes, setCustomerNotes] = useState<string | null>(null);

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
    reValidateMode: "onChange",
    defaultValues: {
      is_send_message: 1,
      appt_service_id: 1,
      mast_price_tier_id: -1,
      // mast_invoice_brand_id: 1,
      appt_car_year: String(new Date().getFullYear()),
      appointment_date: today,
      appointment_drop_time: parseApiTime("07:00"),
      // appointment_pickup_time: '',
      appt_status: 1,
      base_packages: [],
      addon_packages: [],
      custom_packages: [
        {
          package_name: "",
          package_price: 0,
        },
      ],
      customer_notes: "",
      ...defaultValues,
    },
  });

  // useEffect(() => {
  //   setValue("appointment_drop_time", formatTimeForApi(dropHour, dropMinute));

  //   if (dropHour && dropMinute) {
  //     clearErrors("appointment_drop_time");
  //   }
  // }, [dropHour, dropMinute, setValue, clearErrors]);

  // useEffect(() => {
  //   const time = formatTimeForApi(dropHour, dropMinute);

  //   setValue("appointment_drop_time", time, {
  //     shouldDirty: true,
  //   });

  //   if (dropHour && dropMinute) {
  //     clearErrors("appointment_drop_time");
  //   }
  // }, [dropHour, dropMinute, setValue, clearErrors]);

  // useEffect(() => {
  //   setValue(
  //     "appointment_pickup_time",
  //     formatTimeForApi(pickupHour, pickupMinute),
  //   );
  //   if (pickupHour && pickupMinute) {
  //     clearErrors("appointment_pickup_time");
  //   }
  // }, [pickupHour, pickupMinute, setValue, clearErrors]);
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

  const handleCancel = () => {
    onCancel?.();
    navigate(`/appointment-details?date=${appointmentDate}`);
  };

  const handleGotoAppointmentOverview = () => {
    // console.log("Item......", item);
    navigate("/appointment-overview", {
      state: {
        appointmentId: appointment.appt_id,
        appointmentCode: appointment.appt_code,
      },
    });
  };

  const { fields, append, remove } = useFieldArray({
    control,
    name: "custom_packages",
  });

  const serviceId = watch("appt_service_id");
  const appointmentDate = watch("appointment_date");
  const brandId = watch("mast_invoice_brand_id");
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

  // Flatten grouped packages
  const allBasePackages = basePackages.flatMap((group) => group.items);
  const allAddonPackages = addonPackages.flatMap((group) => group.items);

  const baseSubtotal = allBasePackages
    .filter((pkg) => baseIds.includes(pkg.id))
    .reduce((sum, pkg) => sum + Number(pkg.price), 0);

  const addonSubtotal = allAddonPackages
    .filter((pkg) => addonIds.includes(pkg.id))
    .reduce((sum, pkg) => sum + Number(pkg.price), 0);

  const customSubtotal = customPackages.reduce(
    (sum, pkg) => sum + Number(pkg.package_price || 0),
    0,
  );

  const totalSubtotal = baseSubtotal + addonSubtotal + customSubtotal;

  // fetch slots
  useEffect(() => {
    (async () => {
      try {
        setFindingSlot(true);
        const res = await apiCallWithToken({ url: "/appointment-time-slots" });
        if (!res.success) return;
        const { hours, minutes } = res.data || {};

        setAllSlots({ hours, minutes });

        setPickupSlots({ hours, minutes });
        setDropSlots({ hours, minutes });

        setPickupMinutes(minutes);
        setDropMinutes(minutes);
      } catch (error: any) {
      } finally {
        setFindingSlot(false);
      }
    })();
  }, []);

  const fetchBookedSlots = async (
    date: string,
    service_id: number,
    type: "pick" | "drop",
    hour: number,
  ) => {
    try {
      setFindingSlot(true);

      const res = await apiCallWithToken({
        url: `/appointment-booked-slots`,
        method: "POST",
        params: {
          date,
          service_id,
          type,
          hour,
        },
      });

      if (!res.success) return;

      const minutes = res.data || [];

      // if (type === "pick") {
      //   setPickupMinutes(minutes);
      //   setBookedPickupMinutes(minutes);

      //   if (!minutes.includes(pickupMinute)) {
      //     setPickupMinute("");
      //   }
      // } else {
      //   setDropMinutes(minutes);
      //   setBookedDropMinutes(minutes);

      //   if (!minutes.includes(dropMinute)) {
      //     setDropMinute("");
      //   }
      // }
      if (type === "pick") {
        setPickupMinutes(minutes);
        setBookedPickupMinutes(minutes);
      } else {
        setDropMinutes(minutes);
        setBookedDropMinutes(minutes);
      }

      return res;
    } finally {
      setFindingSlot(false);
    }
  };

  // New
  useEffect(() => {
    if (!appointmentDate || !serviceId) return;

    if (pickupHour) {
      const hour24 = convertTo24Hour(pickupHour); // "4 PM" -> 16
      fetchBookedSlots(appointmentDate, serviceId, "pick", hour24);
    }

    if (dropHour) {
      const hour24 = convertTo24Hour(dropHour);
      fetchBookedSlots(appointmentDate, serviceId, "drop", hour24);
    }
  }, [appointmentDate, serviceId]);

  // useEffect(() => {
  //   if (!brandAuto || !serviceTypes.length) return;

  //   const service: any = serviceTypes.find(
  //     (s: any) => s.service_id === Number(serviceId),
  //   );

  //   if (service?.default_brand?.id !== brandId) {
  //     setValue("mast_invoice_brand_id", service?.default_brand?.id, {
  //       shouldValidate: true,
  //     });
  //   }
  // }, [serviceId, serviceTypes, brandAuto, brandId, setValue]);
  useEffect(() => {
    if (isEdit || !brandAuto || !serviceTypes.length) return;

    const service: any = serviceTypes.find(
      (s: any) => s.service_id === Number(serviceId),
    );

    if (service?.default_brand?.id !== brandId) {
      setValue("mast_invoice_brand_id", service?.default_brand?.id, {
        shouldValidate: true,
      });
    }
  }, [isEdit, serviceId, serviceTypes, brandAuto, brandId, setValue]);

  const handleResetAuto = () => {
    setBrandAuto(true);

    const service: any = serviceTypes.find(
      (s: any) => s.service_id === Number(serviceId),
    );

    if (service?.default_brand?.id) {
      setValue("mast_invoice_brand_id", service.default_brand.id, {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
  };

  // useEffect(() => {
  //   if (tiers?.length) {
  //     setValue("mast_price_tier_id", tiers[0].id);
  //   }
  // }, [tiers]);
  //   useEffect(() => {
  //   const current = getValues("mast_price_tier_id");
  //   if (current && current !== -1 && !tiers.some((t: any) => t.id === current)) {
  //     setValue("mast_price_tier_id", -1);
  //   }
  // }, [tiers]);

  // Fetch and prefill on mount
  useEffect(() => {
    if (!appointmentId || !isEdit) {
      if (!isEdit) {
        setDropHour("7 AM");
        setDropMinute("");
        // setPickupHour("4 PM");
        // setPickupMinute("00");
      }
      return;
    }

    const fetch = async () => {
      setLoading(true);
      try {
        const res = await apiCallWithToken({
          url: `appointments/${appointmentId}`,
        });
        if (!res.success) return;
        const d = res.data;

        reset({
          is_send_message: d.is_send_message || 1,
          appt_service_id: d.appt_service_id,
          mast_invoice_brand_id: d.mast_invoice_brand_id,
          customer_name: d.customer?.customer_name,
          customer_phone: d.customer?.customer_phone,
          customer_email: d.customer?.customer_email ?? undefined,
          appt_car_year: d.appt_car_year,
          appt_make_id: d.appt_make_id ?? undefined,
          appt_model_id: d.appt_model_id ?? undefined,
          mast_price_tier_id: d.mast_price_tier_id ?? -1,
          appointment_date: d.appointment_date,
          appointment_drop_time: parseApiTime(d.appointment_drop_time),
          appointment_pickup_time: d.appointment_pickup_time
            ? parseApiTime(d.appointment_pickup_time)
            : "",
          appt_status: d.appt_status,
          comment: d.comment ?? "",
          base_packages: d?.base_packages?.map((dt: any) => dt.package_id),
          addon_packages: d?.addon_packages?.map((dt: any) => dt.package_id),
          custom_packages: d?.custom_packages?.map((dt: any) => ({
            package_name: dt.pck_name,
            package_price: dt.pck_cost,
          })),
          customer_notes: d.customer_notes ?? "",
        });

        // if (d.appointment_pickup_time) {
        //   const [hour, minute] = d.appointment_pickup_time.split(":");

        //   const pickupHour24 = Number(hour);
        //   const pickupPeriod = pickupHour24 >= 12 ? "PM" : "AM";
        //   const pickupHour12 = pickupHour24 % 12 || 12;

        //   setPickupHour(`${pickupHour12} ${pickupPeriod}`);
        //   setPickupMinute(minute);
        // } else {
        //   setPickupHour("");
        //   setPickupMinute("");
        // }

        const [_hour, _minute] = d.appointment_drop_time.split(":");

        const dropHour24 = Number(_hour);
        const dropPeriod = dropHour24 >= 12 ? "PM" : "AM";
        const dropHour12 = dropHour24 % 12 || 12;

        setDropHour(`${dropHour12} ${dropPeriod}`);
        setDropMinute(_minute);
        setCustomerNotes(d.customer_notes ?? null);

        setAppointment({
          appt_id: d.appt_id,
          appt_code: d.appointment_code,
        });
      } catch (error: any) {
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [appointmentId, tiers, isEdit, allSlots]);

  // const filteredCustomPackages = (data: any) =>
  //   data.filter(
  //     (pkg: any) =>
  //       pkg.package_name.trim() !== "" && Number(pkg.package_price) > 0,
  //   );

  const filteredCustomPackages = (
    data?: {
      package_name: string;
      package_price: number;
    }[],
  ) => {
    return (data ?? [])
      .filter((pkg) => pkg.package_name?.trim() !== "")
      .map((pkg) => ({
        package_name: pkg.package_name.trim(),
        package_price: Number(pkg.package_price) || 0,
      }));
  };
  // ── Submit ────────────────────────────────────────────────────────────────
  const onSubmit = async (data: FormData) => {
    // console.log("Submitted.....", data);

    if (pickupHour && !pickupMinute) {
      toast.error("Please select pickup minutes.");
      return;
    }

    if (!pickupHour && pickupMinute) {
      toast.error("Please select pickup hour.");
      return;
    }
    // console.log("^^^^", data.customer_phone);
    // return;
    const payload = {
      appt_service_id: data.appt_service_id,
      mast_invoice_brand_id: data.mast_invoice_brand_id,
      customer_name: data.customer_name,
      customer_phone: data.customer_phone,
      customer_email: data.customer_email,
      appt_car_year: data.appt_car_year,
      appt_make_id: data?.appt_make_id || null,
      appt_model_id: data?.appt_model_id || null,
      mast_price_tier_id:
        data.mast_price_tier_id == -1 ? null : data.mast_price_tier_id,
      appointment_date: formatDateForApi(data.appointment_date),
      appointment_drop_time: data.appointment_drop_time,
      appointment_pickup_time: data?.appointment_pickup_time,
      appt_status: data.appt_status,
      comment: data.comment ?? "",
      base_packages: (data.base_packages ?? []).map((id) => ({
        mast_package_id: id,
      })),
      addon_packages:
        (data.addon_packages ?? []).map((id) => ({
          mast_package_id: id,
        })) || null,
      custom_packages: filteredCustomPackages(data?.custom_packages),
      is_send_message: data.is_send_message ?? 1,
    };

    try {
      setLoading(true);
      const res = await apiCallWithToken({
        url: isEdit ? `appointments/${appointmentId}` : "appointments",
        method: isEdit ? "PUT" : "POST",
        data: payload,
      });

      if (!res.success) {
        window.alert("Failed to save appointment");
        return;
      }
      onSuccess?.();
      toast.success(
        res.message ||
          `Appointment ${isEdit ? "edited" : "created"} successfully`,
      );
      navigate(`/appointment-details?date=${appointmentDate}`);
    } catch (e) {
      console.error(e);
      const msg = getFirstErrorMessage(e);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleClickAddCustomPackage = () => {
    append({
      package_name: "",
      package_price: 0,
    });
  };

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  const customerSearchWithNumber = async (number: string) => {
    setLoading(true);
    try {
      const res = await apiCallWithToken({
        url: `/customers/find-by-phone/${number}`,
      });

      if (!res.success) return;
      const c = res.data;
      const d = c?.last_appointment;
      reset({
        appt_service_id: d.appt_service_id,
        mast_invoice_brand_id: d.mast_invoice_brand_id,
        customer_name: c?.customer_name,
        customer_phone: c?.customer_phone,
        customer_email: c?.customer_email || "",
        appt_car_year: d.appt_car_year,
        appt_make_id: d.appt_make_id,
        appt_model_id: d.appt_model_id,
        // mast_price_tier_id: d.mast_price_tier_id,
        mast_price_tier_id: -1,

        appointment_date: today,
        appointment_drop_time: parseApiTime(d.appointment_drop_time),
        // appointment_pickup_time: parseApiTime(d.appointment_pickup_time),
        appointment_pickup_time: "",

        // appt_status: d.appt_status,
        appt_status: 1,
        comment: "",
        base_packages: d?.base_packages?.map((dt: any) => dt.package_id),
        addon_packages: d?.addon_packages?.map((dt: any) => dt.package_id),
        custom_packages: d?.custom_packages?.map((dt: any) => ({
          package_name: dt.pck_name,
          package_price: dt.pck_cost,
        })),
        customer_notes: d.customer_notes ?? "",
      });
      // drop
      const [_hour, _minute] = d.appointment_drop_time.split(":");
      const dropHour24 = Number(_hour);
      const dropPeriod = dropHour24 >= 12 ? "PM" : "AM";
      const dropHour12 = dropHour24 % 12 || 12;

      setDropHour(`${dropHour12} ${dropPeriod}`);
      setDropMinute(_minute);

      // pickup
      // if (d.appointment_pickup_time) {
      //   const [hour, minute] = d.appointment_pickup_time.split(":");
      //   const pickupHour24 = Number(hour);
      //   const pickupPeriod = pickupHour24 >= 12 ? "PM" : "AM";
      //   const pickupHour12 = pickupHour24 % 12 || 12;

      //   setPickupHour(`${pickupHour12} ${pickupPeriod}`);
      //   setPickupMinute(minute);
      // } else {
      //   setPickupHour("");
      //   setPickupMinute("");
      // }
      // const [hour, minute] = d.appointment_pickup_time.split(":");

      // const pickupHour24 = Number(hour);
      // const pickupPeriod = pickupHour24 >= 12 ? "PM" : "AM";
      // const pickupHour12 = pickupHour24 % 12 || 12;

      // setPickupHour(`${pickupHour12} ${pickupPeriod}`);
      // // setPickupMinute(minute);
      // const __res = await fetchBookedSlots(
      //   today,
      //   d.appt_service_id,
      //   "pick",
      //   pickupHour24,
      // );

      // const unavailablePickup = __res?.data || [];
      // const foundPickup: any = allSlots?.minutes?.find(
      //   (m: any) =>
      //     !unavailablePickup.includes(String(m.value).padStart(2, "0")),
      // );
      // const freePickupMinute = foundPickup ? String(foundPickup.value) : "00";

      // setPickupMinute(freePickupMinute ?? "00");
      // setValue(
      //   "appointment_pickup_time",
      //   parseApiTime(
      //     `${String(pickupHour24).padStart(2, "0")}:${freePickupMinute ?? "00"}`,
      //   ),
      // );

      // const [_hour, _minute] = d.appointment_drop_time.split(":");

      // const dropHour24 = Number(_hour);
      // const dropPeriod = dropHour24 >= 12 ? "PM" : "AM";
      // const dropHour12 = dropHour24 % 12 || 12;

      // setDropHour(`${dropHour12} ${dropPeriod}`);
      // // setDropMinute(_minute);
      // const _res: any = await fetchBookedSlots(
      //   today,
      //   d.appt_service_id,
      //   "drop",
      //   dropHour24,
      // );

      // const unavailableDrop = _res?.data || [];
      // // snap to first minute NOT in unavailableDrop
      // const foundDrop: any = allSlots?.minutes?.find(
      //   (m: any) => !unavailableDrop.includes(String(m.value).padStart(2, "0")),
      // );
      // const freeDropMinute = foundDrop ? String(foundDrop.value) : "00";

      // setDropMinute(freeDropMinute ?? "00");
      // setValue(
      //   "appointment_drop_time",
      //   parseApiTime(
      //     `${String(dropHour24).padStart(2, "0")}:${freeDropMinute ?? "00"}`,
      //   ),
      // );
    } catch (error: any) {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (phone.trim().length < 10 || isEdit || loadingModels) {
      return;
    }
    if (searchedPhoneRef.current === phone) return; // already searched, don't re-trigger
    searchedPhoneRef.current = phone;

    customerSearchWithNumber(phone);
  }, [phone, isEdit, loadingModels]);

  return (
    <div className={styles.page}>
      <PageLoader loading={loading} />
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <button
            className={styles.backBtn}
            type="button"
            onClick={isEdit ? handleGotoAppointmentOverview : handleCancel}
          >
            <ChevronLeft size={18} />
          </button>
          <h1 className={styles.title}>
            {isEdit ? "Edit Appointment" : "New Appointment"}
          </h1>
        </div>
        <div className={styles.headerRight}>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={isEdit ? handleGotoAppointmentOverview : handleCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.createBtn}
            onClick={handleSubmit(onSubmit)}
            disabled={isSubmitting}
          >
            {isSubmitting
              ? "Saving…"
              : isEdit
                ? "Update Appointment"
                : "Create Appointment"}
          </button>
        </div>
      </div>

      <form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
        {/* ── Service Type + Invoice Brand ── */}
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
                      setValue("custom_packages", [
                        {
                          package_name: "",
                          package_price: 0,
                        },
                      ]);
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
              {!brandAuto && (
                <p className={styles.resetText} onClick={handleResetAuto}>
                  Reset to auto
                </p>
              )}
              <FieldError message={errors.mast_invoice_brand_id?.message} />
            </div>
          </div>
        </div>

        {/* ── Customer + Vehicle ── */}
        <div className={styles.twoCol}>
          {/* Customer */}
          <div className={styles.card}>
            <h4>CUSTOMER</h4>
            <div className={styles.fieldGroup}>
              <div>
                <Label required>PHONE</Label>
                <input
                  className={inp(!!errors.customer_phone)}
                  placeholder="4031234567"
                  {...phoneRegister}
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

                    if (allowedKeys.includes(e.key)) return;

                    // Allow digits, space, +, -, (, )
                    if (!/^[0-9+\-()\s]$/.test(e.key)) {
                      e.preventDefault();
                      return;
                    }

                    // Max 15 characters
                    if (e.currentTarget.value.length >= 15) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    phoneRegister.onChange(e);
                    setPhone(e.target.value);
                  }}
                />
                <FieldError message={errors.customer_phone?.message} />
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
            </div>
          </div>

          {/* Vehicle */}
          <div className={styles.card}>
            <h4>VEHICLE</h4>
            <div className={styles.fieldGroup}>
              <div>
                <Label>YEAR</Label>
                <input
                  className={inp(!!errors.appt_car_year)}
                  placeholder="2026"
                  {...register("appt_car_year")}
                />
                {/* <FieldError message={errors.appt_car_year?.message} /> */}
              </div>

              <div>
                <Label>MAKE</Label>
                <select
                  className={inp(!!errors.appt_make_id)}
                  disabled={loadingMakes}
                  {...register("appt_make_id", { valueAsNumber: true })}
                  onChange={(e) => {
                    setValue("appt_make_id", Number(e.target.value), {
                      shouldValidate: true,
                    });
                    setValue("appt_model_id", 0); // reset model
                  }}
                >
                  <option value={0}>
                    {loadingMakes ? "Loading…" : "Select make…"}
                  </option>
                  {makes.map((m: any) => (
                    <option key={m.make_id} value={m.make_id}>
                      {m.make_name}
                    </option>
                  ))}
                </select>
                {/* <FieldError message={errors.appt_make_id?.message} /> */}
              </div>

              <div>
                <Label>MODEL</Label>
                <select
                  className={inp(!!errors.appt_model_id)}
                  disabled={!makeId || loadingModels}
                  {...register("appt_model_id", { valueAsNumber: true })}
                >
                  <option value={0}>
                    {loadingModels
                      ? "Loading…"
                      : !makeId
                        ? "Pick a make first"
                        : "Select model…"}
                  </option>
                  {models.map((m: any) => (
                    <option key={m.model_id} value={m.model_id}>
                      {m.model_name}
                    </option>
                  ))}
                </select>
                {/* <FieldError message={errors.appt_model_id?.message} /> */}
              </div>

              <div>
                <Label>PRICING TIER</Label>
                <select
                  className={inp(!!errors.mast_price_tier_id)}
                  {...register("mast_price_tier_id", {
                    setValueAs: (v) => (v === "" ? undefined : Number(v)),
                  })}
                >
                  <option key={"default"} value={-1}>
                    No Pricing Tier
                  </option>
                  {tiers.map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.tier_name}
                    </option>
                  ))}
                </select>
                {/* <FieldError message={errors.mast_price_tier_id?.message} /> */}
              </div>
            </div>
          </div>
        </div>

        {/* ── Packages + Scheduling ── */}
        <div className={styles.twoCol}>
          {/* Packages */}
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
                {/* <FieldError message={errors.base_packages?.message} /> */}
              </div>
              <div>
                <Label>ADD-ON PACKAGES</Label>
                <Controller
                  name="addon_packages"
                  control={control}
                  render={({ field }) => {
                    return (
                      <PackageSelector
                        value={field.value || []}
                        onChange={field.onChange}
                        options={addonPackages}
                        placeholder="Search add-ons..."
                        showCheckbox
                      />
                    );
                  }}
                />
                {/* <FieldError message={errors.addon_packages?.message} /> */}

                {totalSubtotal > 0 && (
                  <div className={styles.packageSubtotal}>
                    <p>Subtotal (before GST)</p>
                    <strong>${totalSubtotal?.toFixed(2)}</strong>
                  </div>
                )}
              </div>

              <div>
                {fields.map((field, index) => (
                  <div
                    key={field.id}
                    style={{
                      paddingBottom: "10px",
                    }}
                  >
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
                        // marginTop: `${index > 0 ? 10 : 0}`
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
                    {/* <FieldError
                      message={
                        errors.custom_packages?.[index]?.package_name?.message
                      }
                    /> */}

                    <div style={{ marginTop: 12 }}>
                      <Label>Custom Package Price</Label>

                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={inp(false)}
                        {...register(`custom_packages.${index}.package_price`, {
                          setValueAs: (v) => (v === "" ? 0 : Number(v)),
                        })}
                        onKeyDown={(e) => {
                          if (
                            e.key === "+" ||
                            e.key === "-" ||
                            e.key === "e" ||
                            e.key === "E"
                          ) {
                            e.preventDefault();
                          }
                        }}
                        onFocus={(e) => {
                          if (e.target.value === "0") {
                            e.target.value = "";
                          }
                        }}
                      />
                      {/* <FieldError
                        message={
                          errors.custom_packages?.[index]?.package_price
                            ?.message
                        }
                      /> */}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  className={styles.addCustomBtn}
                  onClick={handleClickAddCustomPackage}
                >
                  + Add custom package
                </button>
              </div>
            </div>
          </div>

          {/* Scheduling */}
          <div className={styles.card}>
            <Label>SCHEDULING</Label>
            <div className={styles.fieldGroup}>
              <div>
                <Label required>DATE</Label>
                <input
                  type="date"
                  min={new Date().toISOString().split("T")[0]}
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
                      const label = e.target.value;

                      setDropHour(label);
                      setDropMinute("");

                      // Reset pickup time if this is your existing requirement
                      setPickupHour("");
                      setPickupMinute("");

                      setValue("appointment_pickup_time", "", {
                        shouldDirty: true,
                      });

                      clearErrors("appointment_pickup_time");
                    }}
                  >
                    <option value="" hidden>
                      Select hour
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
                    value={dropMinute}
                    onChange={(e) => setDropMinute(e.target.value)}
                  >
                    <option value="" disabled>
                      Select minute
                    </option>
                    {/* {allSlots?.minutes?.map((m: any) => {
                      const isDisabled = isEdit
                        ? false
                        : bookedDropMinutes.includes(
                            String(m.value).padStart(2, "0"),
                          );
                      return (
                        <option
                          key={m.value}
                          value={m.value}
                          disabled={isDisabled}
                        >
                          {m.value}
                        </option>
                      );
                    })} */}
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
                    onChange={(e) => {
                      const label = e.target.value;
                      const [hour] = label.split(" ");
                      setPickupHour(label);

                      const _hour = hourTo24(label);

                      fetchBookedSlots(
                        appointmentDate,
                        Number(serviceId),
                        "pick",
                        Number(_hour),
                      );
                    }}
                  >
                    <option value="" hidden>
                      Select hour
                    </option>
                    {allSlots?.hours?.map((h: any) => (
                      <option
                        key={h.value}
                        value={h.label}
                        // disabled={
                        //   Boolean(dropHour) &&
                        //   hourTo24(h.label) <= hourTo24(dropHour)
                        // }
                      >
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
                      Select minute
                    </option>
                    {/* {allSlots?.minutes?.map((m: any) => (
                      <option
                        key={m.value}
                        value={m.value}
                        disabled={
                          isEdit
                            ? false
                            : bookedPickupMinutes.includes(
                                String(m.value).padStart(2, "0"),
                              )
                        }
                      >
                        {m.value}
                      </option>
                    ))} */}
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
                <Label>COMMENT</Label>
                <textarea
                  className={`${inp(false)} ${styles.textarea}`}
                  placeholder="Internal notes…"
                  rows={3}
                  {...register("comment")}
                />
              </div>
              {/* <CustomerNotes /> */}
              {isEdit && customerNotes && (
                <Controller
                  name="customer_notes"
                  control={control}
                  render={({ field }) => (
                    <CustomerNotes
                      appointmentId={appointmentId}
                      value={watch("customer_notes") ?? ""}
                      onSaved={(v) =>
                        setValue("customer_notes", v, { shouldDirty: true })
                      }
                    />
                  )}
                />
              )}
              <div className={styles.sendMessageRow}>
                <label className={styles.sendMessageLabel}>
                  <input
                    type="checkbox"
                    checked={watch("is_send_message") === 1}
                    onChange={(e: any) =>
                      setValue("is_send_message", e.target.checked ? 1 : 0, {
                        shouldDirty: true,
                      })
                    }
                  />

                  <span className={styles.sendMessageTitle}>
                    Send confirmation message
                  </span>
                </label>

                <span className={styles.sendMessageHint}>
                  — Applies only to this appointment. Useful for landlines or
                  business numbers.
                </span>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
