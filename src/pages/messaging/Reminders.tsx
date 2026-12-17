import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  FileText,
  Plus,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiCallWithToken } from "../../axios/apiCall";
import useDebounce from "../../hooks/useDebounce";
import styles from "./messaging.module.css";
import styles2 from "../appointment/appointment.module.css";
import { toast } from "sonner";
import CustomTable from "../../components/table/CustomTable";
import PageLoader from "../../components/loader/PageLoader";
import { getFirstErrorMessage } from "../../utils/helper";
import { formatReminderTime } from "../../utils/date";

type MasterService = {
  service_id: number;
  service_name: string;
};

export type ApiAppointment = {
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

  last_reminder?: any;
  appointment_packages?: {
    appt_package_id: number;
    appointment_id: string;
    package_id: number | null;
    pck_name: string;
  }[];
};

type LastReminder = {
  appointment_id: number;
  scheduled_at: string;
  sent_at: string;
  status: number;
  channel: string;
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
  lastReminder: LastReminder | null;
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

const SERVICE_COLORS = ["#e11d24", "#3b82f6", "#f5b301", "#10b981", "#8b5cf6"];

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
  if (!time || time === "00:00:00") return "--:--";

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
  if (item.appt_status === 2) return "CONFIRMED";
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
    lastReminder: item.last_reminder,
  };
};
export default function Reminders() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const dateParam = searchParams.get("date");
  const initialDate = parseDateParam(dateParam) || new Date();

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());

  const [search, setSearch] = useState("");
  const [selectedServiceId, setSelectedServiceId] = useState("");

  const [services, setServices] = useState<MasterService[]>([]);
  const [servicesLoaded, setServicesLoaded] = useState(false);
  const [appointments, setAppointments] = useState<AppointmentCardItem[]>([]);
  const [serviceSummary, setServiceSummary] = useState<ServiceSummaryItem[]>(
    [],
  );
  const [showSendConfirm, setShowSendConfirm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [hasFetched, setHasFetched] = useState(false);
  const debouncedSearch = useDebounce(search, 500);

  const [modalInfo, setModalInfo] = useState<{
    open: boolean;
    info: any | null;
  }>({
    open: false,
    info: null,
  });

  const [detailsLoading, setDetailsLoading] = useState(false);
  const [selectedBrandId, setSelectedBrandId] = useState<string>("");
  const [selectedReminderApptId, setSelectedReminderApptId] = useState<
    number | null
  >(null);
  const [selectedChannel, setSelectedChannel] = useState<string>("sms");
  const [sending, setSending] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);
  const [brandChanging, setBrandChanging] = useState(false);
  const [enabledDates, setEnabledDates] = useState<Set<string>>(new Set());
  const [datesLoading, setDatesLoading] = useState(false);
  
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
          setServices(res.data || []);
        }
      } catch (error) {
        console.error("Failed to fetch services", error);
      } finally {
        setServicesLoaded(true);
      }
    };

    fetchServices();
  }, []);

  const fetchReminders = async (controller?: AbortController) => {
    setLoading(true);
    setHasFetched(false);

    try {
      const params = new URLSearchParams();

      params.set("date", makeApiDate(selectedDate));

      const res = await apiCallWithToken({
        url: `/messaging/reminders?${params.toString()}`,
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
        console.error("Failed to fetch appointments by date", error);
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

  const hasNoReminders = !loading && hasFetched && appointments.length === 0;
  const isReminderLoading = loading || !hasFetched;
  const getServiceBadgeClass = (cardType: string) => {
    if (cardType === "detailing") return styles.detailing;
    if (cardType === "ppf") return styles.ppf;
    if (cardType === "tinting") return styles.tinting;

    return styles.detailing;
  };

  useEffect(() => {
    if (!servicesLoaded) return;

    const controller = new AbortController();

    fetchReminders(controller);

    return () => {
      controller.abort();
    };
  }, [servicesLoaded, selectedDate]);

  const selectedDay = selectedDate.getDate();
  const selectedMonth = selectedDate.getMonth();
  const selectedYear = selectedDate.getFullYear();

  const monthTitle = `${MONTH_NAMES[viewMonth].slice(0, 3).toUpperCase()} ${viewYear}`;

  const pageTitle = selectedDate
    .toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    })
    .toUpperCase();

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

  const getSelectedBrandIdFromDetails = (details: any) => {
    return (
      details?.selected_brand_id ||
      details?.brand_id ||
      details?.mast_invoice_brand_id ||
      details?.invoice_brand?.id ||
      details?.appointment?.mast_invoice_brand_id ||
      details?.appointment?.invoice_brand?.id ||
      details?.appointment?.service?.default_brand?.id ||
      details?.service?.default_brand?.id ||
      ""
    );
  };

  const fetchDetails = async (
    id: number,
    brandId?: number | string | null,
    openModal = true,
  ) => {
    if (openModal) {
      setDetailsLoading(true);
    } else {
      setBrandChanging(true);
    }

    try {
      const finalBrandId = brandId || selectedBrandId;

      if (!finalBrandId) {
        toast.error("Brand ID is missing");
        return;
      }

      const requestedBrandId = String(finalBrandId);

      // Keep selected brand immediately
      setSelectedBrandId(requestedBrandId);

      const res = await apiCallWithToken({
        url: "/messaging/send_reminder_details",
        method: "POST",
        data: {
          appt_id: id,
          brand_id: Number(requestedBrandId),
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to fetch reminder details");
        return;
      }

      const details = res.data?.data || res.data || {};
      const defaultBrandId = getSelectedBrandIdFromDetails(details);

      setSelectedReminderApptId(id);
      setSelectedBrandId(
        openModal && defaultBrandId ? String(defaultBrandId) : requestedBrandId,
      );

      setModalInfo({
        open: true,
        info: details,
      });
    } catch (error: any) {
      console.error("Failed to fetch reminder details", error);
      toast.error("Something went wrong while fetching reminder details");
    } finally {
      if (openModal) {
        setDetailsLoading(false);
      } else {
        setBrandChanging(false);
      }
    }
  };

  const sendReminder = async () => {
    if (!selectedReminderApptId) {
      toast.error("Appointment ID is missing");
      return;
    }

    if (!selectedBrandId) {
      toast.error("Brand ID is missing");
      return;
    }

    const payload = {
      appt_id: selectedReminderApptId,
      brand_id: Number(selectedBrandId),
      channel: selectedChannel,
    };

    try {
      setSending(true);

      const res = await apiCallWithToken({
        url: "/messaging/send-reminder",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to send reminder");
        return;
      }

      toast.success(res.message || "Reminder sent successfully");

      setModalInfo({
        open: false,
        info: null,
      });

      setSelectedReminderApptId(null);
      setSelectedBrandId("");
      setSelectedChannel("sms");

      fetchReminders();
    } catch (error: any) {
      console.error("Failed to send reminder", error);

      const msg =
        getFirstErrorMessage(error) ||
        "Something went wrong while sending reminder";

      toast.error(msg);
    } finally {
      setSending(false);
    }
  };

  const sendAllReminders = async () => {
    const apptIds = appointments
      .filter((item) => item?.lastReminder?.status != 1)
      .map((item) => item.id);

    if (apptIds.length === 0) {
      toast.error("No reminders available to send");
      return;
    }

    const brandId =
      appointments.find((item) => item.brandId)?.brandId ||
      Number(selectedBrandId) ||
      1;

    const payload = {
      appt_ids: apptIds,
      brand_id: Number(brandId),
      channel: "both",
    };

    try {
      setSendingAll(true);

      const res = await apiCallWithToken({
        url: "/messaging/send-reminder-all",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to send all reminders");
        return;
      }

      toast.success(res.message || "All reminders sent successfully");

      fetchReminders();
    } catch (error: any) {
      console.error("Failed to send all reminders", error);

      const msg =
        getFirstErrorMessage(error) ||
        "Something went wrong while sending all reminders";

      toast.error(msg);
    } finally {
      setSendingAll(false);
    }
  };

  const handleReminderBrandChange = async (brandId: number | string) => {
    if (!selectedReminderApptId) {
      toast.error("Appointment ID is missing");
      return;
    }

    setSelectedBrandId(String(brandId));

    await fetchDetails(selectedReminderApptId, brandId, false);
  };

  const handleChannelClick = (channel: string) => {
    setSelectedChannel(channel);
  };

  const closeReminderModal = () => {
    setModalInfo({
      open: false,
      info: null,
    });

    setSelectedBrandId("");
  };

  const reminderDetails = modalInfo.info || {};

  const reminderCustomer =
    reminderDetails.customer ||
    reminderDetails.appointment?.customer ||
    reminderDetails;

  const reminderVehicle =
    reminderDetails.vehicle ||
    [
      reminderDetails.appt_car_year ||
        reminderDetails.appointment?.appt_car_year,
      reminderDetails.make?.make_name ||
        reminderDetails.appointment?.make?.make_name,
      reminderDetails.make_model?.model_name ||
        reminderDetails.appointment?.make_model?.model_name,
    ]
      .filter(Boolean)
      .join(" ");

  const reminderService =
    reminderDetails.service?.service_name ||
    reminderDetails.appointment?.service?.service_name ||
    reminderDetails.service_name ||
    "Car Detailing";

  const reminderPhone =
    reminderCustomer.customer_phone ||
    reminderCustomer.customer_phoneno ||
    reminderCustomer.phone ||
    reminderDetails.phone ||
    "";

  const reminderEmail =
    reminderCustomer.customer_email ||
    reminderCustomer.email ||
    reminderDetails.appointment?.customer?.customer_email ||
    reminderDetails.appointment?.customer?.email ||
    reminderDetails.customer_email ||
    reminderDetails.email ||
    "";

  const reminderBrands = reminderDetails.brands ||
    reminderDetails.brand_options ||
    reminderDetails.invoice_brands || [
      { id: 1, brand_name: "Happy Bays" },
      { id: 2, brand_name: "Calgary Car Detailing" },
      { id: 3, brand_name: "Calgary Window Tinting" },
    ];

  const reminderMessage =
    reminderDetails.message_preview ||
    reminderDetails.preview_message ||
    reminderDetails.message ||
    `Reminder: Your ${reminderVehicle || "vehicle"} ${reminderService} appointment is scheduled soon.`;

  const selectedDateLabel = makeDateKey(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate(),
  );

  const notSentReminderCount = appointments.filter(
    (item) => item?.lastReminder?.status != 1,
  ).length;
  useEffect(() => {
  const controller = new AbortController();

  const fetchAppointmentDates = async () => {
    setDatesLoading(true);

    try {
      const res = await apiCallWithToken({
        url: `/appointments/all-appointment-dates?month=${viewMonth + 1}&year=${viewYear}`,
        signal: controller.signal,
      });

      if (!res.success) {
        setEnabledDates(new Set());
        return;
      }

      const dates = new Set<string>(
        (res.data?.appointment_dates || []).map(
          (item: { appointment_date: string }) => item.appointment_date,
        ),
      );

      setEnabledDates(dates);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Failed to fetch appointment dates", error);
        setEnabledDates(new Set());
      }
    } finally {
      if (!controller.signal.aborted) {
        setDatesLoading(false);
      }
    }
  };

  fetchAppointmentDates();

  return () => {
    controller.abort();
  };
}, [viewMonth, viewYear]);

  return (
    <section className={styles.reviewDetailsPage}>
      <PageLoader loading={loading} />
      <div className="row gx-3">
        <div className="col-xl-3 col-lg-3 col-md-12 calendar-column">
          <aside className={styles2.dayCalendarCardOuter}>
            <div className={styles2.dayCalendarCard}>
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

                  const dateKey = makeDateKey(viewYear, viewMonth, day);

                    const isSelected =
                      day === selectedDay &&
                      viewMonth === selectedMonth &&
                      viewYear === selectedYear;

                    const isEnabled = enabledDates.has(dateKey);
                    const isDisabled = !isEnabled || datesLoading;

                    return (
                      <span
                        key={day}
                        role="button"
                        tabIndex={isDisabled ? -1 : 0}
                        aria-disabled={isDisabled}
                        className={`
                          ${isSelected ? styles2.calendarSelected : ""}
                          ${isDisabled ? styles2.calendarDisabled : ""}
                        `}
                        onClick={() => {
                          if (isDisabled) return;

                          handleSelectDate(day);
                        }}
                        onKeyDown={(e) => {
                          if (
                            (e.key === "Enter" || e.key === " ") &&
                            !isDisabled
                          ) {
                            e.preventDefault();
                            handleSelectDate(day);
                          }
                        }}
                      >
                        {day}
                      </span>
                    );
                })}
              </div>
            </div>
            <div className="text-center pt-md-3 text-muted mb-3">
              {notSentReminderCount > 0
                ? `${notSentReminderCount} not yet sent`
                : "All Sent"}
            </div>
          </aside>
        </div>

        <div className="col d-flex flex-column h-100">
          <main className={styles.dayViewContent}>
            <div className={styles.messagingTimeline}>
              <div className={`${styles.topBar} card`}>
                <h4 className={styles.date}>{selectedDateLabel}</h4>
                {notSentReminderCount > 0 &&
                  (showSendConfirm ? (
                    <div className={styles.confirmPopup}>
                      <span>
                        Send to {notSentReminderCount} appointment
                        {notSentReminderCount > 1 ? "s" : ""}?
                      </span>

                      <div className={styles.confirmActions}>
                        <button
                          // className={styles.confirmBtn}
                          className={styles.sendBtnLg}
                          onClick={() => {
                            setShowSendConfirm(false);
                            sendAllReminders();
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
                      disabled={sendingAll || appointments.length === 0}
                    >
                      <Send size={16} />
                      <span>
                        {sendingAll ? "Sending..." : "Send all reminders"}
                      </span>
                    </button>
                  ))}
              </div>

              {isReminderLoading ? (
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
                        style={{ width: 70, height: 34, borderRadius: 999 }}
                      />
                    </div>
                  ))}
                </div>
              ) : hasNoReminders ? (
                <div className={styles.emptyReminderCard}>
                  <div className={styles.emptyReminderIcon}>🔔</div>

                  <h4>No reminders found</h4>

                  <p>There are no pending reminders for the selected date.</p>
                </div>
              ) : (
                <div className={styles.list}>
                  {appointments.map((item) => (
                    <div
                      key={item.id}
                      className={`${styles.item} ${styles.reminderItem} ${!item?.lastReminder ? styles.noLastReminder : ""}`}
                    >
                      <div
                        className={`${styles.timeOuter} d-inline-flex reminder-one gap-2 align-items-md-center`}
                      >
                        <div className={styles.time}>
                          {item?.time.split(" ")[0]}
                          <span>{item.time.split(" ")[1]}</span>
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
                            className={`${styles.badge} ${getServiceBadgeClass(item.cardType)}`}
                          >
                            {item.cardType.toUpperCase()}
                          </span>

                          <span className={styles.serviceName}>
                            {item.brandName || item.service}
                          </span>
                        </div>
                      </div>
                      <div
                        className={`${styles.actionsOuter} d-flex reminder-one gap-2 align-items-center`}
                      >
                        {item?.lastReminder?.status == 1 && (
                          <div className={styles.sendStatus}>
                            <span className={styles.reminderBadge}>
                              Reminder Sent
                            </span>

                            {item.lastReminder?.sent_at && (
                              <span className={styles.reminderTime}>
                                {formatReminderTime(item.lastReminder.sent_at)}
                              </span>
                            )}
                          </div>
                        )}
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className={styles.sendBtn}
                            onClick={() => fetchDetails(item.id, item.brandId)}
                            disabled={detailsLoading}
                          >
                            {item?.lastReminder?.status == 1
                              ? "Send Again"
                              : "Send"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
      {modalInfo.open && (
        <div className={styles.modalOverlay} onClick={closeReminderModal}>
          <div
            className={styles.reminderModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.reminderModalHeader}>
              <h4>Send Reminder</h4>

              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={closeReminderModal}
              >
                ×
              </button>
            </div>

            <div className={styles.reminderCustomerCard}>
              <strong>{reminderCustomer.customer_name || "Customer"}</strong>

              <span>
                {reminderVehicle || "Vehicle not added"} · {reminderService}
              </span>

              <small>{reminderPhone || "No phone"}</small>
              <small>
                {reminderEmail?.trim() ? reminderEmail : "No email"}
              </small>
            </div>

            <div className={styles.modalFieldBlock}>
              <label>BRAND</label>

              <div className={styles.brandOptions}>
                {reminderBrands.map((brand: any) => (
                  <button
                    key={brand.id || brand.brand_name}
                    type="button"
                    className={`${styles.brandOptionBtn} ${
                      String(selectedBrandId) === String(brand.id)
                        ? styles.brandOptionActive
                        : ""
                    }`}
                    onClick={() => handleReminderBrandChange(brand.id)}
                    disabled={brandChanging}
                  >
                    {brand.brand_name}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.modalFieldBlock}>
              <label>SEND VIA</label>

              <div className={styles.brandOptions}>
                <button
                  type="button"
                  className={`${styles.brandOptionBtn} ${selectedChannel == "sms" ? styles.brandOptionActive : ""}`}
                  onClick={() => handleChannelClick("sms")}
                >
                  Sms
                </button>
                <button
                  type="button"
                  className={`${styles.brandOptionBtn} ${selectedChannel == "email" ? styles.brandOptionActive : ""}`}
                  onClick={() => handleChannelClick("email")}
                >
                  Email
                </button>
                <button
                  type="button"
                  className={`${styles.brandOptionBtn} ${selectedChannel == "both" ? styles.brandOptionActive : ""}`}
                  onClick={() => handleChannelClick("both")}
                >
                  Both
                </button>
              </div>
            </div>

            <div className={styles.modalFieldBlock}>
              <label>MESSAGE PREVIEW</label>

              <div className={styles.messagePreview}>
                {brandChanging
                  ? "Updating message preview..."
                  : reminderMessage}
              </div>
            </div>

            <div className={styles.reminderModalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={closeReminderModal}
              >
                Cancel
              </button>

              <button
                type="button"
                className={styles.modalSendBtn}
                onClick={sendReminder}
                disabled={sending}
              >
                <Send size={14} />
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
