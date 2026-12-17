import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, MessageCircle, Send } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { apiCallWithToken } from "../../axios/apiCall";
import useDebounce from "../../hooks/useDebounce";
import FeedbackConversationModal from "../../components/modal/FeedbackConversationModal";
import styles from "./messaging.module.css";
import styles2 from "../appointment/appointment.module.css";

// ---------- Types ----------

type MasterService = {
  service_id: number;
  service_name: string;
};

type ApiAppointment = {
  appt_id: number;
  appointment_code?: string;
  appt_customer_id?: number;
  appt_service_id: number;
  mast_invoice_brand_id?: number;
  appt_car_year?: string;
  appointment_date?: string;
  appointment_pickup_time?: string;
  appointment_drop_time?: string;
  appt_status?: number;
  appt_shop_status?: number;

  customer?: {
    customer_id?: number;
    customer_name?: string;
    customer_phone?: string;
    customer_phoneno?: string;
    phone?: string;
    customer_email?: string;
    email?: string;
  } | null;

  status?: {
    id?: number;
    name?: string;
    color_code?: string;
  } | null;

  make?: {
    make_id?: number;
    make_name?: string;
  } | null;

  make_model?: {
    model_id?: number;
    model_name?: string;
  } | null;

  service?: {
    service_id?: number;
    service_name?: string;
    default_brand?: {
      id?: number;
      brand_name?: string;
      laravel_through_key?: number;
    };
  } | null;

  invoice_brand?: {
    id?: number;
    brand_name?: string;
  } | null;

  last_feedback: LastFeedback | null;
  is_feedback_sent?: boolean;
  last_feedback_req: LastFeedbackReq | null;

  appointment_packages?: {
    appt_package_id: number;
    appointment_id: string;
    package_id: number | null;
    pck_name: string;
  }[];
};

type LastFeedback = {
  appointment_id: number;
  scheduled_at?: string;
  sent_at?: string;
  status: number;
  channel?: string;
   message?: string;
};
type LastFeedbackReq = {
  appointment_id: number;
  scheduled_at?: string;
  sent_at?: string;
  status: number;
  channel?: string;
  message?: string; // last customer reply text (confirm exact API field name)
};

type AppointmentCardItem = {
  id: number;
  time: string;
  customerName: string;
  phone: string;
  serviceId: number | null;
  service: string;
  brandId: number | null;
  brandName: string;
  packageName: string;
  vehicle: string;
  status: string;
  statusColor?: string;
  cardType: string;
  hasWorkOrder: boolean;
  lastFeedback: LastFeedback | null;
  isFeedbackSent: boolean;
  lastFeedbackReq: LastFeedbackReq | null;
};

type ServiceSummaryItem = {
  service_id: number;
  service_name: string;
  booked_appointments?: number;
  max_appointments?: number;
};

type FeedbackFilter = "all" | "needs-feedback" | "awaiting-reply";

// ---------- Constants ----------

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// ---------- Helpers ----------

const pad = (value: number) => String(value).padStart(2, "0");

const makeDateKey = (year: number, month: number, day: number) =>
  `${year}-${pad(month + 1)}-${pad(day)}`;

const makeApiDate = (date: Date) =>
  `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;

const parseDateParam = (dateParam: string | null) => {
  if (!dateParam) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const [year, month, day] = dateParam.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  if (/^\d{2}-\d{2}-\d{4}$/.test(dateParam)) {
    const [day, month, year] = dateParam.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  return null;
};

const formatTime = (time?: string) => {
  if (!time || time === "00:00:00") return "Waiting";

  const [h, m] = time.split(":");
  const hour = Number(h);

  if (Number.isNaN(hour)) return time;

  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;

  return `${h12}:${m || "00"} ${ampm}`;
};

const extractAppointments = (data: any): ApiAppointment[] =>
  data?.appointments ?? data?.data?.appointments ?? [];

const extractServiceSummary = (data: any): ServiceSummaryItem[] =>
  data?.services ?? data?.data?.services ?? [];

const getServiceNameById = (
  serviceId: number | null,
  responseServices: ServiceSummaryItem[],
  masterServices: MasterService[],
) => {
  if (!serviceId) return "Service";

  return (
    responseServices.find((s) => s.service_id === serviceId)?.service_name ||
    masterServices.find((s) => s.service_id === serviceId)?.service_name ||
    "Service"
  );
};

const getPackageText = (packages?: ApiAppointment["appointment_packages"]) => {
  if (!packages || packages.length === 0) return "Package not added";

  const first = packages[0]?.pck_name || "Package";

  return packages.length > 1 ? `${first} +${packages.length - 1}` : first;
};

const getVehicleText = (item: ApiAppointment) =>
  [item.appt_car_year, item.make?.make_name, item.make_model?.model_name]
    .filter(Boolean)
    .join(" ") || "Vehicle not added";

const getStatusLabel = (item: ApiAppointment) => {
  if (item.status?.name) return item.status.name.toUpperCase();

  switch (item.appt_status) {
    case 1:
      return "PENDING";
    case 2:
    case 3:
      return "COMPLETED";
    case 4:
      return "CANCELLED";
    default:
      return "PENDING";
  }
};

const getCardType = (serviceName: string) => {
  const name = serviceName.toLowerCase();

  if (name.includes("ppf")) return "ppf";
  if (name.includes("tint")) return "tinting";

  return "detailing";
};

const normalizeAppointment = (
  item: ApiAppointment,
  responseServices: ServiceSummaryItem[],
  masterServices: MasterService[],
): AppointmentCardItem => {
  const serviceId = item.appt_service_id || null;

  const serviceName =
    item.service?.service_name ||
    getServiceNameById(serviceId, responseServices, masterServices);

  const brandId =
    item.mast_invoice_brand_id ||
    item.invoice_brand?.id ||
    item.service?.default_brand?.id ||
    null;

  const brandName =
    item.invoice_brand?.brand_name ||
    item.service?.default_brand?.brand_name ||
    "";

  return {
    id: item.appt_id,
    time: formatTime(item.appointment_drop_time),
    customerName:
      item.customer?.customer_name ||
      `Customer #${item.appt_customer_id || "NA"}`,
    phone:
      item.customer?.customer_phone ||
      item.customer?.customer_phoneno ||
      item.customer?.phone ||
      "No phone",
    serviceId,
    service: serviceName.toUpperCase(),
    brandId,
    brandName,
    packageName: getPackageText(item.appointment_packages),
    vehicle: getVehicleText(item),
    status: getStatusLabel(item),
    statusColor: item.status?.color_code,
    cardType: getCardType(serviceName),
    hasWorkOrder: false,
    lastFeedback: item.last_feedback || null,
    isFeedbackSent: item.is_feedback_sent || false,
    lastFeedbackReq: item.last_feedback_req || null,
  };
};

const getSelectedFeedbackBrandIdFromDetails = (details: any) => {
  const appointment = details?.appointment || {};

  return (
    details?.selected_brand_id ||
    details?.brand_id ||
    appointment?.mast_invoice_brand_id ||
    appointment?.invoice_brand?.id ||
    appointment?.service?.default_brand?.id ||
    ""
  );
};

// ---------- Component ----------

export default function Feedback() {
  const [searchParams, setSearchParams] = useSearchParams();

  const dateParam = searchParams.get("date");
  const initialDate = parseDateParam(dateParam) || new Date();

  // Calendar
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [enabledDates, setEnabledDates] = useState<Set<string>>(new Set());

  // Filters
  const [search, setSearch] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [completedOnly, setCompletedOnly] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<FeedbackFilter>("all");
  const debouncedSearch = useDebounce(search, 500);

  // Data
  const [services, setServices] = useState<MasterService[]>([]);
  const [servicesLoaded, setServicesLoaded] = useState(false);
  const [appointments, setAppointments] = useState<AppointmentCardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasFetched, setHasFetched] = useState(false);

  // Send-all-feedback UI
  const [showSendConfirm, setShowSendConfirm] = useState(false);
  const [sendingAllFeedback, setSendingAllFeedback] = useState(false);

  // Single feedback request modal
  const [feedbackModalInfo, setFeedbackModalInfo] = useState<{
    open: boolean;
    info: any | null;
  }>({ open: false, info: null });
  const [feedbackDetailsLoading, setFeedbackDetailsLoading] = useState(false);
  const [feedbackBrandChanging, setFeedbackBrandChanging] = useState(false);
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [selectedFeedbackApptId, setSelectedFeedbackApptId] = useState<
    number | null
  >(null);
  const [selectedFeedbackBrandId, setSelectedFeedbackBrandId] =
    useState<string>("");
  const [selectedFeedbackSendVia, setSelectedFeedbackSendVia] = useState("sms");
  const [feedbackMessage, setFeedbackMessage] = useState<string>("");

  // Conversation modal
  const [showModal, setShowModal] = useState(false);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<
    number | null
  >(null);
  const [selectedBrandId, setSelectedBrandId] = useState<
    number | string | null
  >(null);
  const [awaitingReplyIds, setAwaitingReplyIds] = useState<number[]>([]);

  // ---------- Effects ----------

  useEffect(() => {
    const parsedDate = parseDateParam(dateParam);
    if (!parsedDate) return;

    setSelectedDate((prev) => {
      const prevKey = makeDateKey(
        prev.getFullYear(),
        prev.getMonth(),
        prev.getDate(),
      );
      const nextKey = makeDateKey(
        parsedDate.getFullYear(),
        parsedDate.getMonth(),
        parsedDate.getDate(),
      );
      return prevKey === nextKey ? prev : parsedDate;
    });

    setViewMonth(parsedDate.getMonth());
    setViewYear(parsedDate.getFullYear());
  }, [dateParam]);

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const res = await apiCallWithToken({ url: "/master-services" });
        if (res.success) setServices(Array.isArray(res.data) ? res.data : []);
      } catch (error) {
        console.error("Failed to fetch services", error);
      } finally {
        setServicesLoaded(true);
      }
    };

    fetchServices();
  }, []);

  const fetchFeedbacks = async (controller?: AbortController) => {
    setLoading(true);
    setHasFetched(false);

    try {
      const params = new URLSearchParams();
      params.set("date", makeApiDate(selectedDate));
      params.set("is_completed", completedOnly ? "1" : "0");
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (selectedServiceId) params.set("service_id", selectedServiceId);

      const res = await apiCallWithToken({
        url: `/messaging/get-feedback?${params.toString()}`,
        signal: controller?.signal,
      });

      if (res.success) {
        const rawData = res.data || {};
        const responseServices = extractServiceSummary(rawData);
        const responseAppointments = extractAppointments(rawData);

        setAppointments(
          responseAppointments.map((item) =>
            normalizeAppointment(item, responseServices, services),
          ),
        );
      } else {
        setAppointments([]);
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Failed to fetch feedback appointments", error);
        setAppointments([]);
      }
    } finally {
      if (!controller?.signal?.aborted) {
        setLoading(false);
        setHasFetched(true);
      }
    }
  };

  useEffect(() => {
    if (!servicesLoaded) return;

    const controller = new AbortController();
    fetchFeedbacks(controller);

    return () => controller.abort();
  }, [
    servicesLoaded,
    selectedDate,
    debouncedSearch,
    selectedServiceId,
    completedOnly,
  ]);

  const fetchBookedDates = async () => {
    try {
      const res = await apiCallWithToken({
        url: `/appointments/all-appointment-dates?month=${viewMonth + 1}&year=${viewYear}&is_completed=${
          completedOnly ? "1" : "0"
        }`,
      });

      if (!res.success) return;

      setEnabledDates(
        new Set(
          res.data?.appointment_dates?.map(
            (item: any) => item.appointment_date,
          ),
        ),
      );
    } catch {
      // silently ignore — calendar just won't highlight dates
    }
  };

  useEffect(() => {
    fetchBookedDates();
  }, [completedOnly, viewMonth, viewYear]);

  // ---------- Derived values ----------

  const selectedDay = selectedDate.getDate();
  const selectedMonth = selectedDate.getMonth();
  const selectedYear = selectedDate.getFullYear();

  const monthTitle = `${MONTH_NAMES[viewMonth].slice(0, 3).toUpperCase()} ${viewYear}`;

  const selectedDateLabel = makeDateKey(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate(),
  );

  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const offset = (firstDayOfWeek + 6) % 7;

    const cells: (number | null)[] = [
      ...Array(offset).fill(null),
      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ];

    while (cells.length % 7 !== 0) cells.push(null);

    return cells;
  }, [viewMonth, viewYear]);

  // ---------- Filter logic ----------
  // needs-feedback  -> is_feedback_sent == false
  // awaiting-reply  -> is_feedback_sent == true AND status == 1 (not yet closed)
  const filteredAppointments = useMemo(() => {
    switch (selectedFilter) {
      case "needs-feedback":
        return appointments.filter((item) => !item.isFeedbackSent);

      case "awaiting-reply":
        return appointments.filter(
          (item) => item.isFeedbackSent && item.lastFeedbackReq?.status === 1,
        );

      default:
        return appointments;
    }
  }, [appointments, selectedFilter]);

  const notSentFeedbackCount = appointments.filter(
    (item) => !item.isFeedbackSent,
  ).length;
  const isFeedbackLoading = loading || !hasFetched;
  const hasNoFeedbacks =
    !isFeedbackLoading && filteredAppointments.length === 0;

  const feedbackDetails = feedbackModalInfo.info || {};
  const feedbackAppointment = feedbackDetails.appointment || {};
  const feedbackCustomer = feedbackAppointment.customer || {};

  const feedbackVehicle =
    [
      feedbackAppointment.appt_car_year,
      feedbackAppointment.make?.make_name,
      feedbackAppointment.make_model?.model_name,
    ]
      .filter(Boolean)
      .join(" ") || "Vehicle not added";

  const feedbackService =
    feedbackAppointment.service?.service_name ||
    getServiceNameById(
      feedbackAppointment.appt_service_id || null,
      [],
      services,
    );

  const feedbackBrands = Array.isArray(feedbackDetails.brands)
    ? feedbackDetails.brands
    : [];

  const characterCount = feedbackMessage.length;
  const smsSegments =
    characterCount === 0 ? 0 : Math.ceil(characterCount / 160);
  const exceedsSingleSms = characterCount > 160;

  // ---------- Handlers ----------

  const handleSelectDate = (day: number) => {
    const dateKey = makeDateKey(viewYear, viewMonth, day);
    setSelectedDate(new Date(viewYear, viewMonth, day));
    setSearchParams({ date: dateKey });
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  const handleSendFeedback = async (
    id: number,
    brandId?: number | string | null,
    openModal = true,
  ) => {
    openModal
      ? setFeedbackDetailsLoading(true)
      : setFeedbackBrandChanging(true);

    try {
      const finalBrandId = brandId || selectedFeedbackBrandId;

      if (!finalBrandId) {
        toast.error("Brand ID is missing");
        return;
      }

      const requestedBrandId = String(finalBrandId);
      setSelectedFeedbackBrandId(requestedBrandId);

      const res = await apiCallWithToken({
        url: "/messaging/request_feedback_details",
        method: "POST",
        data: { appt_id: id, brand_id: Number(requestedBrandId) },
      });

      setFeedbackMessage(res.data.message);

      if (!res.success) {
        toast.error(res.message || "Failed to fetch feedback details");
        return;
      }

      const details = res.data?.data || res.data || {};
      const defaultBrandId = getSelectedFeedbackBrandIdFromDetails(details);
      const channelKeys = Object.keys(details.channels || {});

      setSelectedFeedbackApptId(id);
      setSelectedFeedbackBrandId(
        openModal && defaultBrandId ? String(defaultBrandId) : requestedBrandId,
      );

      setSelectedFeedbackSendVia((current) =>
        current && channelKeys.includes(current)
          ? current
          : channelKeys.includes("sms")
            ? "sms"
            : channelKeys[0] || "sms",
      );

      setFeedbackModalInfo({ open: true, info: details });
    } catch (error) {
      console.error("Failed to fetch feedback details", error);
      toast.error("Something went wrong while fetching feedback details");
    } finally {
      openModal
        ? setFeedbackDetailsLoading(false)
        : setFeedbackBrandChanging(false);
    }
  };

  const handleFeedbackBrandChange = async (brandId: number | string) => {
    if (!selectedFeedbackApptId) {
      toast.error("Appointment ID is missing");
      return;
    }

    setSelectedFeedbackBrandId(String(brandId));
    await handleSendFeedback(selectedFeedbackApptId, brandId, false);
  };

  const closeFeedbackModal = () => {
    setFeedbackModalInfo({ open: false, info: null });
    setSelectedFeedbackBrandId("");
    setSelectedFeedbackSendVia("sms");
    setSelectedFeedbackApptId(null);
  };

  const handleSendAllFeedbacks = async () => {
    const apptIds = appointments
      .filter((item) => item.lastFeedback?.status != 1)
      .map((item) => item.id);

    if (apptIds.length === 0) {
      toast.error("No feedback requests available to send");
      return;
    }

    const brandId =
      appointments.find((item) => item.brandId)?.brandId ||
      Number(selectedFeedbackBrandId) ||
      1;

    try {
      setSendingAllFeedback(true);

      const res = await apiCallWithToken({
        url: "/messaging/send-feedback-request-all",
        method: "POST",
        data: { appt_ids: apptIds, brand_id: Number(brandId) },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to send all feedback requests");
        return;
      }

      toast.success(res.message || "All feedback requests sent successfully");
      fetchFeedbacks();
    } catch (error) {
      console.error("Failed to send all feedback requests", error);
      toast.error("Something went wrong while sending all feedback requests");
    } finally {
      setSendingAllFeedback(false);
    }
  };

  // const handleSend = async () => {
  //   if (!selectedFeedbackApptId) {
  //     toast.error("Appointment ID is missing");
  //     return;
  //   }

  //   if (!selectedFeedbackBrandId) {
  //     toast.error("Brand ID is missing");
  //     return;
  //   }

  //   const message = feedbackMessage.trim();

  //   if (!message) {
  //     toast.error("Message is required");
  //     return;
  //   }

  //   try {
  //     setSendingFeedback(true);

  //     const [feedbackRes, chatRes] = await Promise.all([
  //       apiCallWithToken({
  //         url: "/messaging/send-feedback-request",
  //         method: "POST",
  //         data: {
  //           appt_id: selectedFeedbackApptId,
  //           brand_id: Number(selectedFeedbackBrandId),
  //           message,
  //         },
  //       }),
  //       apiCallWithToken({
  //         url: "/messaging/send-chat-message",
  //         method: "POST",
  //         data: { appt_id: selectedFeedbackApptId, message },
  //       }),
  //     ]);

  //     if (!feedbackRes.success) {
  //       toast.error(feedbackRes.message || "Failed to send feedback request");
  //       return;
  //     }

  //     if (!chatRes.success) {
  //       toast.error(chatRes.message || "Failed to send chat message");
  //       return;
  //     }

  //     toast.success("Feedback and message sent successfully");

  //     setAwaitingReplyIds((prev) => [...prev, Number(selectedFeedbackApptId)]);
  //     setFeedbackModalInfo({ open: false, info: null });
  //     setSelectedFeedbackBrandId("");
  //     setSelectedFeedbackSendVia("sms");
  //     setSelectedFeedbackApptId(null);
  //     setFeedbackMessage("");

  //     await fetchFeedbacks();
  //   } catch (error) {
  //     console.error("Failed to send feedback and chat:", error);
  //     toast.error("Something went wrong while sending");
  //   } finally {
  //     setSendingFeedback(false);
  //   }
  // };
    const handleSend = async () => {
    if (!selectedFeedbackApptId) {
      toast.error("Appointment ID is missing");
      return;
    }

    if (!selectedFeedbackBrandId) {
      toast.error("Brand ID is missing");
      return;
    }

    const message = feedbackMessage.trim();

    if (!message) {
      toast.error("Message is required");
      return;
    }

    try {
      setSendingFeedback(true);

      const feedbackRes = await apiCallWithToken({
        url: "/messaging/send-feedback-request",
        method: "POST",
        data: {
          appt_id: selectedFeedbackApptId,
          brand_id: Number(selectedFeedbackBrandId),
          message,
        },
      });

      if (!feedbackRes.success) {
        toast.error(feedbackRes.message || "Failed to send feedback request");
        return;
      }

      toast.success("Feedback request sent successfully");

      setAwaitingReplyIds((prev) => [...prev, Number(selectedFeedbackApptId)]);
      setFeedbackModalInfo({ open: false, info: null });
      setSelectedFeedbackBrandId("");
      setSelectedFeedbackSendVia("sms");
      setSelectedFeedbackApptId(null);
      setFeedbackMessage("");

      await fetchFeedbacks();
    } catch (error) {
      console.error("Failed to send feedback:", error);
      toast.error("Something went wrong while sending");
    } finally {
      setSendingFeedback(false);
    }
  };
  const handleConversationStatusChange = (apptId: number, status: number) => {
    if (selectedFilter === "awaiting-reply" && status === 2) {
      setAppointments((prev) => prev.filter((item) => item.id !== apptId));
      return;
    }
    setAppointments((prev) =>
      prev.map((item) =>
        item.id === apptId
          ? {
              ...item,
              lastFeedbackReq: item.lastFeedbackReq
                ? { ...item.lastFeedbackReq, status }
                : item.lastFeedbackReq,
            }
          : item,
      ),
    );
  };

  const getCardTypeClass = (cardType: string) => {
    if (cardType === "detailing") return styles.detailing;
    if (cardType === "ppf") return styles.ppf || styles.tinting;
    return styles.tinting;
  };

  const openConversationModal = (item: AppointmentCardItem) => {
    setSelectedAppointmentId(item.id);
    setSelectedBrandId(item.brandId);
    setShowModal(true);
  };
  const awaitingReplyCount = useMemo(
    () => appointments.filter((item) => item.lastFeedback !== null).length,
    [appointments],
  );
  // ---------- Render ----------

  console.log(filteredAppointments)
  return (
    <section className={styles.reviewDetailsPage}>
      <div className="row gx-3">
        <div className="col-xl-3 col-lg-3 col-md-12 calendar-column">
          <aside className={styles2.dayCalendarCard}>
            <div className={styles2.dayCalendarHeader}>
              <button
                type="button"
                className={styles2.calendarArrow}
                onClick={handlePrevMonth}
              >
                <ChevronLeft size={15} />
              </button>

              <h4>{monthTitle}</h4>

              <button
                type="button"
                className={styles2.calendarArrow}
                onClick={handleNextMonth}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <div className={styles2.dayCalendarWeek}>
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>

            <div className={styles2.dayCalendarGrid}>
              {calendarCells.map((day, index) => {
                if (!day) return <span key={`empty-${index}`} />;

                const date = `${viewYear}-${pad(viewMonth + 1)}-${pad(day)}`;
                const isEnabled = enabledDates.has(date);
                const isSelected =
                  day === selectedDay &&
                  viewMonth === selectedMonth &&
                  viewYear === selectedYear;

                return (
                  <span
                    key={day}
                    role="button"
                    tabIndex={0}
                    className={`
                      ${isSelected ? styles2.calendarSelected : ""}
                      ${!isEnabled ? styles2.calendarDisabled : ""}
                    `}
                    onClick={() => isEnabled && handleSelectDate(day)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && handleSelectDate(day)
                    }
                  >
                    {day}
                  </span>
                );
              })}
            </div>
          </aside>

          {selectedFilter === "awaiting-reply" && (
            <p
              className="text-center text-secondary mb-0 py-2"
              style={{ fontSize: "10px" }}
            >
              Tap a highlighted date to filter by date.
            </p>
          )}

          <label className={styles.reviewOnlyFilter}>
            <input
              type="checkbox"
              checked={completedOnly}
              onChange={(e) => setCompletedOnly(e.target.checked)}
            />
            Completed only
          </label>

          <div className="py-2">
            <div className="px-3 pb-2 text-uppercase text-secondary fw-semibold small">
              Show
            </div>

            {(
              [
                ["all", "All"],
                ["needs-feedback", "Needs Feedback"],
                ["awaiting-reply", "Awaiting Reply"],
              ] as [FeedbackFilter, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`w-100 border-0 text-start px-3 py-2 small ${styles.filterButton} ${
                  selectedFilter === value
                    ? "text-primary fw-medium"
                    : "text-secondary"
                }`}
                onClick={() => setSelectedFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="col d-flex flex-column h-100">
          <main className={styles.dayViewContent}>
            <div className={styles.messagingTimeline}>
              <div className={`${styles.topBar} card`}>
                <h4 className={styles.date}>
                  {selectedFilter === "awaiting-reply"
                    ? `${filteredAppointments.length} feedback requests awaiting customer reply`
                    : selectedDateLabel}
                </h4>

                {notSentFeedbackCount > 0 &&
                  selectedFilter !== "awaiting-reply" &&
                  (showSendConfirm ? (
                    <div className={styles.confirmPopup}>
                      <span>
                        Send to all {notSentFeedbackCount}
                        {notSentFeedbackCount > 1 ? "s" : ""}?
                      </span>

                      <div className={styles.confirmActions}>
                        <button
                          className={styles.sendBtnLg}
                          onClick={() => {
                            setShowSendConfirm(false);
                            handleSendAllFeedbacks();
                          }}
                        >
                          Confirm
                        </button>

                        <button
                          className={styles.cancelBtn}
                          onClick={() => setShowSendConfirm(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={styles.sendBtnLg}
                      onClick={() => setShowSendConfirm(true)}
                      disabled={sendingAllFeedback || appointments.length === 0}
                    >
                      <Send size={16} />
                      <span>
                        {sendingAllFeedback
                          ? "Sending..."
                          : "Send all feedback requests"}
                      </span>
                    </button>
                  ))}
              </div>

              {isFeedbackLoading ? (
                <div className={styles.cardsGrid}>
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className={styles.skeletonRow}>
                      <div className={styles.skeletonTime}>
                        <div
                          className={styles.skeletonLine}
                          style={{ width: 42, height: 16 }}
                        />
                        <div
                          className={styles.skeletonLine}
                          style={{ width: 22, height: 12, marginTop: 6 }}
                        />
                      </div>

                      <div className={styles.skeletonInfo}>
                        <div
                          className={styles.skeletonLine}
                          style={{ width: 140, height: 18 }}
                        />
                        <div
                          className={styles.skeletonLine}
                          style={{ width: 120, height: 14, marginTop: 8 }}
                        />
                      </div>

                      <div className={styles.skeletonMeta}>
                        <div
                          className={styles.skeletonBadge}
                          style={{ width: 70, height: 24 }}
                        />
                        <div
                          className={styles.skeletonLine}
                          style={{ width: 150, height: 16 }}
                        />
                      </div>

                      <div
                        className={styles.skeletonBadge}
                        style={{ width: 120, height: 34, borderRadius: 999 }}
                      />
                    </div>
                  ))}
                </div>
              ) : hasNoFeedbacks ? (
                <div className={styles.emptyReminderCard}>
                  <div className={styles.emptyReminderIcon}>⭐</div>
                  <h4>No feedback requests found</h4>
                  <p>
                    There are no completed appointments available for feedback
                    requests on the selected date.
                  </p>
                </div>
              ) : (
                <div className={styles.list}>
                  {filteredAppointments.map((item) => {
                    const [timeValue, periodValue] = item.time.split(" ");

                    return (
                      <div
                        key={item.id}
                        className={`${styles.item} ${styles.reminderItem} ${
                          !item.lastFeedback ? styles.noLastReminder : ""
                        } `}
                        onClick={() => {
                          item.isFeedbackSent
                            ? openConversationModal(item)
                            : handleSendFeedback(item.id, item.brandId);
                        }}
                      >
                        <div
                          className={`${styles.timeOuter} d-inline-flex reminder-one gap-2 align-items-md-center`}
                        >
                          <div className={styles.time}>
                            {timeValue}
                            {periodValue && <span>{periodValue}</span>}
                          </div>

                          {selectedFilter === "awaiting-reply" && (
                            <div className={styles.info}>
                              <h4>{item.customerName}</h4>
                              <p>{item.vehicle}</p>
                            </div>
                          )}
                        </div>

                        <div
                          className={`${styles.serviceOuter} d-flex reminder-one gap-2 align-items-center`}
                        >
                          <div className={styles.service}>
                            <span
                              // role="button"
                              // tabIndex={0}
                              // onClick={(e) => {
                              //   e.stopPropagation();
                              //   handleSendFeedback(item.id, item.brandId);
                              // }}
                              // onKeyDown={(e) => {
                              //   if (e.key === "Enter" || e.key === " ") {
                              //     e.stopPropagation();
                              //     handleSendFeedback(item.id, item.brandId);
                              //   }
                              // }}
                              className={`${styles.badge} ${getCardTypeClass(item.cardType)}`}
                            >
                              {item.cardType.toUpperCase()}
                            </span>

                            <span
                              // role="button"
                              // tabIndex={0}
                              // onClick={(e) => {
                              //   e.stopPropagation();
                              //   handleSendFeedback(item.id, item.brandId);
                              // }}
                              // onKeyDown={(e) => {
                              //   if (e.key === "Enter" || e.key === " ") {
                              //     e.stopPropagation();
                              //     handleSendFeedback(item.id, item.brandId);
                              //   }
                              // }}
                              className={`${styles.app_status} ${
                                styles[item.status?.toLowerCase()] || ""
                              }`}
                            >
                              {item.status}
                            </span>

                            <span
                              className={`${styles.serviceName} text-nowrap`}
                            >
                              {item.brandName || item.service}
                            </span>
                          </div>
                        </div>

                        <div className="d-flex flex-column align-items-end justify-content-end gap-1 w-100">
                          {!item.isFeedbackSent ? (
                            // is_feedback_sent == false -> Normal / Needs Feedback state
                            <>
                              <button
                                type="button"
                                className={styles.sendBtnSm}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSendFeedback(item.id, item.brandId);
                                }}
                                disabled={feedbackDetailsLoading}
                              >
                                Needs Feedback
                              </button>

                              <div className={styles.actions}>
                                <button
                                  type="button"
                                  className={styles.sendBtnMd}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSendFeedback(item.id, item.brandId);
                                  }}
                                  disabled={feedbackDetailsLoading}
                                >
                                  <Send size={14} />
                                  Request Feedback
                                </button>
                              </div>
                            </>
                          ) : item?.lastFeedback?.status === 2 ? (
                            // is_feedback_sent == true AND status == 2 -> Closed
                            <div className="text-center">
                              <div className="mb-2">
                                <span
                                  className="close-badge"
                                  style={{
                                    color: "#62748e",
                                    backgroundColor: "#f1f5f9",
                                    borderColor: "#e2e8f0",
                                    fontSize: "11px",
                                    fontWeight: 500,
                                  }}
                                >
                                  Closed
                                </span>
                              </div>

                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-1"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openConversationModal(item);
                                }}
                                style={{ fontSize: "11px", fontWeight: 500 }}
                              >
                                <MessageCircle size={12} />
                                View Conversation
                              </button>
                            </div>
                          ) : (
                            // is_feedback_sent == true AND status == 1 ->
                            // View Conversation + last reply / Awaiting reply
                            <div className="text-center">
                              <div className="mb-1">
                                {item.lastFeedback?.message ? (
                                  <div
                                    className="text-secondary mb-2"
                                    style={{ fontSize: "10px" }}
                                  >
                                    {(() => {
                                      const words = item.lastFeedback?.message
                                        .trim()
                                        .split(/\s+/);
                                      return `${words.slice(0, 3).join(" ")}${words.length > 3 ? "..." : ""}`;
                                    })()}
                                  </div>
                                ) : (
                                  <span
                                    className="close-badge"
                                    style={{
                                      color: "#2563eb",
                                      backgroundColor: "#eff6ff",
                                      borderColor: "#bfdbfe",
                                      fontSize: "11px",
                                      fontWeight: 500,
                                      cursor: "pointer",
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openConversationModal(item);
                                    }}
                                  >
                                    Awaiting Reply
                                  </span>
                                )}
                              </div>
                              {item?.lastFeedback?.status !== 2 && (
                                <div
                                  className="text-secondary mb-2"
                                  style={{ fontSize: "10px" }}
                                >
                                  Sent •
                                  {item.lastFeedbackReq?.sent_at
                                    ? new Date(
                                        item.lastFeedbackReq.sent_at,
                                      ).toLocaleString(undefined, {
                                        month: "short",
                                        day: "numeric",
                                        hour: "numeric",
                                        minute: "2-digit",
                                        hour12: true,
                                      })
                                    : "—"}
                                </div>
                              )}

                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary rounded-pill px-2 py-1"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openConversationModal(item);
                                }}
                                style={{ fontSize: "11px", fontWeight: 500 }}
                              >
                                <MessageCircle size={12} />
                                View Conversation
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
      <FeedbackConversationModal
        show={showModal}
        onClose={() => {
          setShowModal(false);
          setSelectedAppointmentId(null);
          setSelectedBrandId(null);
        }}
        appointmentId={selectedAppointmentId}
        brandId={selectedBrandId}
        info={appointments.find((a) => a.id === selectedAppointmentId) || null}
        selectedFilter={selectedFilter}
        onStatusChange={handleConversationStatusChange}
        initialStatus={
          appointments.find((a) => a.id === selectedAppointmentId)
            ?.lastFeedbackReq?.status
        }
      />

      {feedbackModalInfo.open && (
        <div className={styles.modalOverlay} onClick={closeFeedbackModal}>
          <div
            className={styles.reminderModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.reminderModalHeader}>
              <div className={styles.reminderModalHeaderContent}>
                <h4>Request Feedback</h4>
                <p className="small m-0">Review and edit before sending</p>
              </div>

              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={closeFeedbackModal}
              >
                ×
              </button>
            </div>

            <div className={styles.reminderCustomerCard}>
               <h5>{feedbackCustomer.customer_name || ""}</h5>
              <span>
                {feedbackVehicle} · {feedbackService}
              </span>
                  <p style={{color:"#99a1af",fontSize: "12px",
  lineHeight: "16px",}}>{feedbackCustomer.customer_phone || ""}</p>

            </div>

            <div className={styles.modalFieldBlock}>
              <label>BRAND</label>

              <div className={styles.brandOptions}>
                {feedbackBrands.map((brand: any) => (
                  <button
                    key={brand.id}
                    type="button"
                    className={`${styles.brandOptionBtn} ${
                      String(selectedFeedbackBrandId) === String(brand.id)
                        ? styles.brandOptionActive
                        : ""
                    }`}
                    onClick={() => handleFeedbackBrandChange(brand.id)}
                    disabled={feedbackBrandChanging}
                  >
                    {brand.brand_name}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.modalFieldBlock}>
              <label>MESSAGE (EDITABLE)</label>

              <textarea
                className={styles.messageTextarea}
                value={feedbackMessage}
                onChange={(e) => setFeedbackMessage(e.target.value)}
                disabled={feedbackBrandChanging || sendingFeedback}
                rows={3}
                placeholder="Enter feedback message..."
              />

              {feedbackMessage.length > 0 && (
                <div className="text-start mt-0">
                  <small
                    className={
                      exceedsSingleSms ? "text-hb-orange" : "text-secondary"
                    }
                  >
                    {characterCount} chars · {smsSegments}{" "}
                    {smsSegments === 1 ? "SMS segment" : "SMS segments"}
                    {exceedsSingleSms && " · exceeds single SMS"}
                  </small>
                </div>
              )}
            </div>

            <div className={styles.reminderModalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={closeFeedbackModal}
              >
                Cancel
              </button>

              <button
                type="button"
                className={styles.modalSendBtn}
                onClick={handleSend}
                disabled={sendingFeedback || !feedbackMessage.trim()}
              >
                <Send size={14} />
                {sendingFeedback ? "Sending..." : "Send Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
