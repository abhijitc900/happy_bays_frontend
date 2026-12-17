import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Send } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { apiCallWithToken } from "../../axios/apiCall";
import useDebounce from "../../hooks/useDebounce";
import styles from "./messaging.module.css";
import styles2 from "../appointment/appointment.module.css";
import { toast } from "sonner";
import { formatReminderTime } from "../../utils/date";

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

  last_review?: any;

  appointment_packages?: {
    appt_package_id: number;
    appointment_id: string;
    package_id: number | null;
    pck_name: string;
  }[];
};

type LastReview = {
  appointment_id: number;
  scheduled_at?: string;
  sent_at?: string;
  status: number;
  channel?: string;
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
  lastReview: LastReview | null;
};

type ServiceSummaryItem = {
  service_id: number;
  service_name: string;
  booked_appointments?: number;
  max_appointments?: number;
};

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

const pad = (value: number) => String(value).padStart(2, "0");

const makeDateKey = (year: number, month: number, day: number) => {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
};

const makeApiDate = (date: Date) => {
  return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`;
};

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

const extractAppointments = (data: any): ApiAppointment[] => {
  const appointments = Array.isArray(data?.appointments)
    ? data.appointments
    : Array.isArray(data?.data?.appointments)
      ? data.data.appointments
      : [];

  return appointments;
};

const extractServiceSummary = (data: any): ServiceSummaryItem[] => {
  if (Array.isArray(data?.services)) {
    return data.services;
  }

  if (Array.isArray(data?.data?.services)) {
    return data.data.services;
  }

  return [];
};

const getServiceNameById = (
  serviceId: number | null,
  responseServices: ServiceSummaryItem[],
  masterServices: MasterService[],
) => {
  if (!serviceId) return "Service";

  return (
    responseServices.find((service) => service.service_id === serviceId)
      ?.service_name ||
    masterServices.find((service) => service.service_id === serviceId)
      ?.service_name ||
    "Service"
  );
};

const getPackageText = (packages?: ApiAppointment["appointment_packages"]) => {
  if (!packages || packages.length === 0) {
    return "Package not added";
  }

  const firstPackage = packages[0]?.pck_name || "Package";

  if (packages.length > 1) {
    return `${firstPackage} +${packages.length - 1}`;
  }

  return firstPackage;
};

const getVehicleText = (item: ApiAppointment) => {
  return (
    [item.appt_car_year, item.make?.make_name, item.make_model?.model_name]
      .filter(Boolean)
      .join(" ") || "Vehicle not added"
  );
};

const getStatusLabel = (item: ApiAppointment) => {
  if (item.status?.name) {
    return item.status.name.toUpperCase();
  }

  if (item.appt_status === 3) return "COMPLETED";
  if (item.appt_status === 4) return "CANCELLED";
  if (item.appt_status === 2) return "COMPLETED";
  if (item.appt_status === 1) return "PENDING";

  return "PENDING";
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
    lastReview: item.last_review || null,
  };
};

export default function Reviews() {
  const [searchParams, setSearchParams] = useSearchParams();

  const dateParam = searchParams.get("date");
  const initialDate = parseDateParam(dateParam) || new Date();

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());

  const [search, setSearch] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [completedOnly, setCompletedOnly] = useState(true);

  const [services, setServices] = useState<MasterService[]>([]);
  const [servicesLoaded, setServicesLoaded] = useState(false);
  const [appointments, setAppointments] = useState<AppointmentCardItem[]>([]);
  const [serviceSummary, setServiceSummary] = useState<ServiceSummaryItem[]>(
    [],
  );

  const [loading, setLoading] = useState(true);
  const [hasFetched, setHasFetched] = useState(false);

  const [reviewModalInfo, setReviewModalInfo] = useState<{
    open: boolean;
    info: any | null;
  }>({
    open: false,
    info: null,
  });

  const [reviewDetailsLoading, setReviewDetailsLoading] = useState(false);

  const [selectedReviewBrandId, setSelectedReviewBrandId] =
    useState<string>("");

  const [selectedReviewSendVia, setSelectedReviewSendVia] = useState("sms");

  const [selectedReviewApptId, setSelectedReviewApptId] = useState<
    number | null
  >(null);

  const [reviewBrandChanging, setReviewBrandChanging] = useState(false);
  const [sendingReview, setSendingReview] = useState(false);
  const [sendingAllReviews, setSendingAllReviews] = useState(false);

  const [enabledDates, setEnabledDates] = useState<Set<string>>(new Set());

  const debouncedSearch = useDebounce(search, 500);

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
        const res = await apiCallWithToken({
          url: "/master-services",
        });

        if (res.success) {
          setServices(Array.isArray(res.data) ? res.data : []);
        }
      } catch (error) {
        console.error("Failed to fetch services", error);
      } finally {
        setServicesLoaded(true);
      }
    };

    fetchServices();
  }, []);

  const fetchReviews = async (controller?: AbortController) => {
    setLoading(true);
    setHasFetched(false);

    try {
      const params = new URLSearchParams();

      params.set("date", makeApiDate(selectedDate));
      params.set("is_completed", completedOnly ? "1" : "0");

      if (debouncedSearch.trim()) {
        params.set("search", debouncedSearch.trim());
      }

      if (selectedServiceId) {
        params.set("service_id", selectedServiceId);
      }

      const res = await apiCallWithToken({
        url: `/messaging/reviews?${params.toString()}`,
        signal: controller?.signal,
      });

      if (res.success) {
        const rawData = res.data || {};
        const responseServices = extractServiceSummary(rawData);
        const responseAppointments = extractAppointments(rawData);

        setServiceSummary(responseServices);

        setAppointments(
          responseAppointments.map((item) =>
            normalizeAppointment(item, responseServices, services),
          ),
        );
      } else {
        setAppointments([]);
        setServiceSummary([]);
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Failed to fetch review appointments by date", error);
        setAppointments([]);
        setServiceSummary([]);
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

    fetchReviews(controller);

    return () => {
      controller.abort();
    };
  }, [
    servicesLoaded,
    selectedDate,
    debouncedSearch,
    selectedServiceId,
    completedOnly,
  ]);

  const selectedDay = selectedDate.getDate();
  const selectedMonth = selectedDate.getMonth();
  const selectedYear = selectedDate.getFullYear();

  const monthTitle = `${MONTH_NAMES[viewMonth].slice(0, 3).toUpperCase()} ${viewYear}`;

  const selectedDateLabel = makeDateKey(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate(),
  );

  // fetch booked dates
  const fetchBookedDates = async () => {
    try {
      const completedStatus = completedOnly ? "1" : "0";
      const res = await apiCallWithToken({
        url: `/appointments/all-appointment-dates?month=${viewMonth + 1}&year=${viewYear}&is_completed=${completedStatus}`,
      });

      if (!res.success) return;
      
      const dates: any = new Set(
        res.data?.appointment_dates?.map((item: any) => item.appointment_date),
      );

      setEnabledDates(dates);
    } catch (error: any) {}
  };

  useEffect(() => {
    fetchBookedDates();
  }, [completedOnly, viewMonth, viewYear]);

  const calendarCells = useMemo(() => {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const offset = (firstDayOfWeek + 6) % 7;

    const cells: (number | null)[] = [
      ...Array(offset).fill(null),
      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ];

    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    return cells;
  }, [viewMonth, viewYear]);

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

  const getSelectedReviewBrandIdFromDetails = (details: any) => {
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

  const handleSendReview = async (
    id: number,
    brandId?: number | string | null,
    openModal = true,
  ) => {
    if (openModal) {
      setReviewDetailsLoading(true);
    } else {
      setReviewBrandChanging(true);
    }

    try {
      const finalBrandId = brandId || selectedReviewBrandId;

      if (!finalBrandId) {
        toast.error("Brand ID is missing");
        return;
      }

      const requestedBrandId = String(finalBrandId);

      setSelectedReviewBrandId(requestedBrandId);

      const res = await apiCallWithToken({
        url: "/messaging/request_review_details",
        method: "POST",
        data: {
          appt_id: id,
          brand_id: Number(requestedBrandId),
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to fetch review details");
        return;
      }

      const details = res.data?.data || res.data || {};
      console.log("details of review data",res)
      const defaultBrandId = getSelectedReviewBrandIdFromDetails(details);
      const channelKeys = Object.keys(details.channels || {});

      setSelectedReviewApptId(id);

      setSelectedReviewBrandId(
        openModal && defaultBrandId ? String(defaultBrandId) : requestedBrandId,
      );

      setSelectedReviewSendVia((current) => {
        if (current && channelKeys.includes(current)) return current;
        return channelKeys.includes("sms") ? "sms" : channelKeys[0] || "sms";
      });

      setReviewModalInfo({
        open: true,
        info: details,
      });
    } catch (error: any) {
      console.error("Failed to fetch review details", error);
      toast.error("Something went wrong while fetching review details");
    } finally {
      if (openModal) {
        setReviewDetailsLoading(false);
      } else {
        setReviewBrandChanging(false);
      }
    }
  };

  const handleReviewBrandChange = async (brandId: number | string) => {
    if (!selectedReviewApptId) {
      toast.error("Appointment ID is missing");
      return;
    }

    setSelectedReviewBrandId(String(brandId));

    await handleSendReview(selectedReviewApptId, brandId, false);
  };

  const closeReviewModal = () => {
    setReviewModalInfo({
      open: false,
      info: null,
    });

    setSelectedReviewBrandId("");
    setSelectedReviewSendVia("sms");
    setSelectedReviewApptId(null);
  };

  const handleSendAllReviews = async () => {
    const apptIds = appointments
      .filter((item) => item?.lastReview?.status != 1)
      .map((item) => item.id);

    if (apptIds.length === 0) {
      toast.error("No review requests available to send");
      return;
    }

    const brandId =
      appointments.find((item) => item.brandId)?.brandId ||
      Number(selectedReviewBrandId) ||
      1;

    const payload = {
      appt_ids: apptIds,
      brand_id: Number(brandId),
      channel: "both",
    };

    try {
      setSendingAllReviews(true);

      const res = await apiCallWithToken({
        url: "/messaging/send-review-request-all",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to send all review requests");
        return;
      }

      toast.success(res.message || "All review requests sent successfully");

      fetchReviews();
    } catch (error: any) {
      console.error("Failed to send all review requests", error);
      toast.error("Something went wrong while sending all review requests");
    } finally {
      setSendingAllReviews(false);
    }
  };

  const sendReviewRequest = async () => {
    if (!selectedReviewApptId) {
      toast.error("Appointment ID is missing");
      return;
    }

    if (!selectedReviewBrandId) {
      toast.error("Brand ID is missing");
      return;
    }

    const payload = {
      appt_id: selectedReviewApptId,
      brand_id: Number(selectedReviewBrandId),
      channel: selectedReviewSendVia,
    };

    try {
      setSendingReview(true);

      const res = await apiCallWithToken({
        url: "/messaging/send-review-request",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to send review request");
        return;
      }

      toast.success(res.message || "Review request sent successfully");

      setReviewModalInfo({
        open: false,
        info: null,
      });

      setSelectedReviewBrandId("");
      setSelectedReviewSendVia("sms");
      setSelectedReviewApptId(null);

      fetchReviews();
    } catch (error: any) {
      console.error("Failed to send review request", error);
      toast.error("Something went wrong while sending review request");
    } finally {
      setSendingReview(false);
    }
  };

  const getCardTypeClass = (cardType: string) => {
    if (cardType === "detailing") return styles.detailing;
    if (cardType === "ppf") return styles.ppf || styles.tinting;

    return styles.tinting;
  };

  const isReviewLoading = loading || !hasFetched;
  const hasNoReviews = !loading && hasFetched && appointments.length === 0;

  const reviewDetails = reviewModalInfo.info || {};
  const reviewAppointment = reviewDetails.appointment || {};
  const reviewCustomer = reviewAppointment.customer || {};

  const reviewVehicle =
    [
      reviewAppointment.appt_car_year,
      reviewAppointment.make?.make_name,
      reviewAppointment.make_model?.model_name,
    ]
      .filter(Boolean)
      .join(" ") || "Vehicle not added";

  const reviewService =
    reviewAppointment.service?.service_name ||
    getServiceNameById(reviewAppointment.appt_service_id || null, [], services);

  const reviewPhone =
    reviewCustomer.customer_phone ||
    reviewCustomer.customer_phoneno ||
    reviewCustomer.phone ||
    "";

  const reviewEmail =
    reviewCustomer.customer_email ||
    reviewCustomer.email ||
    reviewAppointment.customer_email ||
    reviewDetails.customer_email ||
    reviewDetails.email ||
    "";

  const reviewBrands = Array.isArray(reviewDetails.brands)
    ? reviewDetails.brands
    : [];

  const reviewSendViaOptions = Object.entries(reviewDetails.channels || {}).map(
    ([value, label]) => ({
      value,
      label: String(label),
    }),
  );

  const reviewMessage = reviewDetails.message || "";
  const notSentReviewCount = appointments.filter(
    (item) => item?.lastReview?.status != 1,
  ).length;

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
              <span>M</span>
              <span>T</span>
              <span>W</span>
              <span>T</span>
              <span>F</span>
              <span>S</span>
              <span>S</span>
            </div>

            <div className={styles2.dayCalendarGrid}>
              {calendarCells.map((day, index) => {
                if (!day) {
                  return <span key={`empty-${index}`} />;
                }

                const date = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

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
                    onClick={() => {
                      if (!isEnabled) return;
                      handleSelectDate(day)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleSelectDate(day);
                      }
                    }}
                  >
                    {day}
                  </span>
                );
              })}
            </div>
          </aside>

          <label className={styles.reviewOnlyFilter}>
            <input
              type="checkbox"
              checked={completedOnly}
              onChange={(e) => setCompletedOnly(e.target.checked)}
            />
            Completed only
          </label>

          <div className={styles.notSentCount}>
            {notSentReviewCount} not yet sent
          </div>
        </div>

        <div className="col d-flex flex-column h-100">
          <main className={styles.dayViewContent}>
            <div className={styles.messagingTimeline}>
              <div className={`${styles.topBar} card`}>
                <h4 className={styles.date}>{selectedDateLabel}</h4>
                {notSentReviewCount > 0 && (
                  <button
                    type="button"
                    className={styles.sendBtn}
                    onClick={handleSendAllReviews}
                    disabled={sendingAllReviews || notSentReviewCount === 0}
                  >
                    <Send size={16} />
                    <span>
                      {sendingAllReviews
                        ? "Sending..."
                        : "Send all review requests"}
                    </span>
                  </button>
                )}
              </div>

              {isReviewLoading ? (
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
              ) : hasNoReviews ? (
                <div className={styles.emptyReminderCard}>
                  <div className={styles.emptyReminderIcon}>⭐</div>

                  <h4>No review requests found</h4>

                  <p>
                    There are no completed appointments available for review
                    requests on the selected date.
                  </p>
                </div>
              ) : (
                <div className={styles.list}>
                  {appointments.map((item) => {
                    const [timeValue, periodValue] = item.time.split(" ");

                    return (
                      <div
                        key={item.id}
                        className={`${styles.item} ${styles.reminderItem} ${!item?.lastReview ? styles.noLastReminder : ""}`}
                      >
                        <div
                          className={`${styles.timeOuter} d-inline-flex reminder-one gap-2 align-items-md-center`}
                        >
                          <div className={styles.time}>
                            {timeValue}
                            {periodValue && <span>{periodValue}</span>}
                          </div>
                          <div className={styles.info}>
                            <h4>{item.customerName}</h4>
                            <p>{item.vehicle}</p>
                          </div>
                        </div>
                        <div
                          className={`${styles.serviceOuter} d-flex reminder-one gap-2 align-items-center`}
                        >
                          <div className={styles.service}>
                            <span
                              className={`${styles.badge} ${getCardTypeClass(
                                item.cardType,
                              )}`}
                            >
                              {item.cardType.toUpperCase()}
                            </span>

                            <span
                              className={`${styles.app_status} ${
                                styles[item.status?.toLowerCase()] || ""
                              }`}
                            >
                              {item.status}
                            </span>

                            <span className={`${styles.serviceName} text-nowrap`}>
                              {item.brandName || item.service}
                            </span>
                          </div>
                        </div>
                        <div
                          className={`${styles.actionsOuter} d-flex reminder-one gap-2 align-items-center`}
                        >
                          {item?.lastReview?.status == 1 && (
                            <div className={styles.sendStatus}>
                              <span className={styles.reminderBadge}>
                                Review Sent
                              </span>

                              {item.lastReview?.sent_at && (
                                <span className={styles.reminderTime}>
                                  {formatReminderTime(item.lastReview.sent_at)}
                                </span>
                              )}
                            </div>
                          )}
                          <div className={styles.actions}>
                            <button
                              type="button"
                              className={styles.sendBtnLg}
                              onClick={() =>
                                handleSendReview(item.id, item.brandId)
                              }
                              disabled={reviewDetailsLoading}
                            >
                              <Send size={14} />
                              {item?.lastReview?.status == 1
                                ? "Send Again"
                                : "Request Review"}
                            </button>
                          </div>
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
      {reviewModalInfo.open && (
        <div className={styles.modalOverlay} onClick={closeReviewModal}>
          <div
            className={styles.reminderModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.reminderModalHeader}>
              <h4>Request Review</h4>

              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={closeReviewModal}
              >
                ×
              </button>
            </div>

            <div className={styles.reminderCustomerCard}>
              <strong>{reviewCustomer.customer_name || "Customer"}</strong>

              <span>
                {reviewVehicle || "Vehicle not added"} · {reviewService}
              </span>

              <small>{reviewPhone || "No phone"}</small>
              <small>{reviewEmail?.trim() ? reviewEmail : "No email"}</small>
            </div>

            <div className={styles.modalFieldBlock}>
              <label>BRAND</label>

              <div className={styles.brandOptions}>
                {reviewBrands.map((brand: any) => (
                  <button
                    key={brand.id}
                    type="button"
                    className={`${styles.brandOptionBtn} ${
                      String(selectedReviewBrandId) === String(brand.id)
                        ? styles.brandOptionActive
                        : ""
                    }`}
                    onClick={() => {
                      handleReviewBrandChange(brand.id);
                    }}
                    disabled={reviewBrandChanging}
                  >
                    {brand.brand_name}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.modalFieldBlock}>
              <label>SEND VIA</label>

              <div className={styles.brandOptions}>
                {reviewSendViaOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`${styles.brandOptionBtn} ${
                      selectedReviewSendVia === option.value
                        ? styles.brandOptionActive
                        : ""
                    }`}
                    onClick={() => setSelectedReviewSendVia(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.modalFieldBlock}>
              <label>MESSAGE PREVIEW</label>

              <div className={styles.messagePreview}>
                {reviewBrandChanging
                  ? "Updating message preview..."
                  : reviewMessage}
              </div>
            </div>

            <div className={styles.reminderModalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={closeReviewModal}
              >
                Cancel
              </button>

              <button
                type="button"
                className={styles.modalSendBtn}
                onClick={sendReviewRequest}
                disabled={sendingReview}
              >
                <Send size={14} />
                {sendingReview ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
