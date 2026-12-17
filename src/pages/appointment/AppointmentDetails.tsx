import { useEffect, useMemo, useState } from "react";
import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock,
  Clock3,
  Edit2,
  FileText,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  CalendarDays,
  Wrench,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiCallWithToken } from "../../axios/apiCall";
import useDebounce from "../../hooks/useDebounce";
import styles from "./appointment.module.css";
import GenerateInvoiceModal from "../../components/modal/GenerateInvoiceModal";
import { isTodayOrFuture } from "../../utils/date";
import ConfirmModal from "../../components/modal/ConfirmationModal";
import { toast } from "sonner";
import { useRole } from "../../hooks/useRole";

type MasterService = {
  service_id: number;
  service_name: string;
};

type WorkOrder = {
  appointment_id: number;
  work_order_id: number;
  link: string;
  status: number;
};

type ApiAppointment = {
  appt_id: number;
  appointment_code?: string;
  appt_customer_id?: number;
  appt_service_id: number;
  appt_car_year?: string;
  appointment_date?: string;
  appointment_pickup_time?: string;
  appointment_drop_time?: string;
  appt_status?: number;
  appt_shop_status?: number;
  invoice_exists: boolean;
  work_order: WorkOrder;
  comment: string;
  show_note?: number;
  next_invoice_code: number;
  customer?: {
    customer_id?: number;
    customer_name?: string;
    customer_phone?: string;
    customer_phoneno?: string;
    phone?: string;
    customer_notes?: string | null;
    highlight_comment?: number;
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

  appointment_packages?: {
    appt_package_id: number;
    appointment_id: string;
    package_id: number | null;
    pck_name: string;
  }[];
};

type AppointmentCardItem = {
  id: number;
  time: string;
  pickupTime: string;
  customerName: string;
  phone: string;
  serviceId: number | null;
  service: string;
  packageName: string;
  vehicle: string;
  invoice_exists: boolean;
  status: string;
  statusColor?: string;
  cardType: string;
  workOrder: WorkOrder;
  comment: string;
  shopStatus: number | null;
  customerNote: string;
  showCustomerNote: boolean;
  showAppointmentNote: boolean;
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

const SERVICE_COLORS = ["#e11d24", "#3b82f6", "#10b981", "#8b5cf6", "#f5b301"];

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

// const extractAppointments = (
//   data: any,
//   isContractor: boolean,
// ): ApiAppointment[] => {
//   const appointments = Array.isArray(data?.appointments)
//     ? data.appointments
//     : Array.isArray(data?.data?.appointments)
//       ? data.data.appointments
//       : [];

//   return isContractor
//     ? appointments.filter((appt: ApiAppointment) => appt.appt_service_id === 1)
//     : appointments;
// };
// const extractAppointments = (data: any, isContractor: boolean) => {
//   const appointments = Array.isArray(data?.appointments)
//     ? data.appointments
//     : Array.isArray(data?.data?.appointments)
//       ? data.data.appointments
//       : [];

//   if (!isContractor) return appointments;

//   const allowedIds = extractServiceSummary(data).map((s) =>
//     Number(s.service_id),
//   );

//   return allowedIds.length
//     ? appointments.filter((a: ApiAppointment) =>
//         allowedIds.includes(Number(a.appt_service_id)),
//       )
//     : appointments;
// };
const extractAppointments = (
  data: any,
  isContractor: boolean,
): ApiAppointment[] => {
  const appointments: ApiAppointment[] = Array.isArray(data?.appointments)
    ? data.appointments
    : Array.isArray(data?.data?.appointments)
      ? data.data.appointments
      : [];

  if (!isContractor) return appointments;

  const allowedIds = extractServiceSummary(data).map((s) =>
    Number(s.service_id),
  );

  return allowedIds.length
    ? appointments.filter((a) => allowedIds.includes(Number(a.appt_service_id)))
    : appointments;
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

const SHOP_STATUS_MAP: Record<number, string> = {
  1: "Waiting",
  2: "Working",
  3: "Ready For Inspection",
  4: "Completed — work verified by office.",
};

const SHOP_STATUS_MAP_CLASS: Record<number, string> = {
  1: "waiting",
  2: "working",
  3: "inspection",
  4: "completed",
};

const SHOP_STATUS_ICON: Record<number, React.ReactNode> = {
  1: <Clock3 size={12} />,
  2: <Wrench size={12} />,
  3: <CircleCheck size={12} />,
  4: <CheckCheck size={12} />,
};

const normalizeAppointment = (
  item: ApiAppointment,
  responseServices: ServiceSummaryItem[],
  masterServices: MasterService[],
): AppointmentCardItem => {
  const serviceId = item.appt_service_id || null;
  const serviceName = getServiceNameById(
    serviceId,
    responseServices,
    masterServices,
  );

  return {
    id: item.appt_id,
    time: formatTime(item.appointment_drop_time),
    pickupTime: formatTime(item.appointment_pickup_time),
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
    invoice_exists: item.invoice_exists,
    packageName: getPackageText(item.appointment_packages),
    vehicle: getVehicleText(item),
    status: getStatusLabel(item),
    statusColor: item.status?.color_code,
    cardType: getCardType(serviceName),
    workOrder: item.work_order,
    comment: item.comment,
    customerNote: item.customer?.customer_notes?.trim() || "",
    showCustomerNote:
      Number(item.customer?.highlight_comment) === 1 &&
      !!item.customer?.customer_notes?.trim(),
    showAppointmentNote: Number(item.show_note) === 1 && !!item.comment?.trim(),
    shopStatus: item.appt_shop_status ?? null,
  };
};

export default function AppointmentDetails() {
  const { isAdmin, isContractor } = useRole();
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
  const [loading, setLoading] = useState(true);
  const [hasFetched, setHasFetched] = useState(false);
  const [invoicePopuopModalOpen, setInvoicePopuopModalOpen] = useState(false);
  const debouncedSearch = useDebounce(search, 500);
  const [appointmentInfo, setAppointmentInfo] = useState<any>({
    appointmentId: null,
    customerName: "",
    appointmentCode: null,
    carDetails: "",
    serviceType: "",
    packages: [],
    totalCost: null,
  });
  const [appointmentDataLoading, setAppointmentDataLoading] = useState(false);
  const [modalApiLoading, setModalApiLoading] = useState(false);
  const [modalInfo, setModalInfo] = useState<any>({
    id: null,
    open: false,
    title: "",
    // message: ''
  });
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

  const fetchAppointmentsByDate = async (controller?: AbortController) => {
    setHasFetched(false);
    setLoading(true);

    try {
      const params = new URLSearchParams();

      params.set("date", makeApiDate(selectedDate));
      params.set("search", debouncedSearch.trim());
      params.set("service_id", selectedServiceId);

      const res = await apiCallWithToken({
        url: `/appointments-by-date?${params.toString()}`,
        signal: controller?.signal,
      });

      if (res.success) {
        const rawData = res.data || {};
        const responseServices = extractServiceSummary(rawData);
        const responseAppointments = extractAppointments(rawData, isContractor);

        setServiceSummary(responseServices);

        setAppointments(
          responseAppointments.map((item) =>
            normalizeAppointment(item, responseServices, services),
          ),
        );
        setHasFetched(true);
      } else {
        setAppointments([]);
        setServiceSummary([]);
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        // console.error("Failed to fetch appointments by date", error);
        setAppointments([]);
        setServiceSummary([]);
        // setHasFetched(true);
      }
    } finally {
      setLoading(false);
      // setHasFetched(true);
    }
  };

  useEffect(() => {
    if (!servicesLoaded) return;

    const controller = new AbortController();

    fetchAppointmentsByDate(controller);

    return () => {
      controller.abort();
    };
  }, [
    servicesLoaded,
    selectedDate,
    debouncedSearch,
    selectedServiceId,
    isContractor,
  ]);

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
    .replace(",", "")
    .toUpperCase();

  console.log("Page", pageTitle);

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

  const handlePrevDate = () => {
    const prevDate = new Date(selectedDate);
    prevDate.setDate(prevDate.getDate() - 1);

    setSearchParams({
      date: makeDateKey(
        prevDate.getFullYear(),
        prevDate.getMonth(),
        prevDate.getDate(),
      ),
    });
  };

  const handleNextDate = () => {
    const nextDate = new Date(selectedDate);
    nextDate.setDate(nextDate.getDate() + 1);

    setSearchParams({
      date: makeDateKey(
        nextDate.getFullYear(),
        nextDate.getMonth(),
        nextDate.getDate(),
      ),
    });
  };

  const handleAddAppointment = () => {
    navigate("/new-appointment", {
      state: {
        day: selectedDay,
        month: selectedMonth,
        year: selectedYear,
      },
    });
  };

  const getServiceBookedCount = (serviceId: number) => {
    const summary = serviceSummary.find(
      (item) => item.service_id === serviceId,
    );

    if (summary) {
      return {
        booked: summary.booked_appointments ?? 0,
        max: summary.max_appointments ?? 0,
      };
    }

    const booked = appointments.filter(
      (item) => item.serviceId === serviceId,
    ).length;

    return {
      booked,
      max: 0,
    };
  };

  const groupedAppointments = useMemo(() => {
    return appointments?.reduce<Record<string, AppointmentCardItem[]>>(
      (acc, item) => {
        if (!acc[item.time]) {
          acc[item.time] = [];
        }

        acc[item.time].push(item);

        return acc;
      },
      {},
    );
  }, [appointments]);

  const getAppointmentCardClass = (cardType: string) => {
    if (cardType === "ppf") return styles.ppfCard;
    if (cardType === "tinting") return styles.tintingCard;

    return styles.detailingCard;
  };

  const summaryServices = serviceSummary.length
    ? serviceSummary
    : services.map((service) => ({
        service_id: service.service_id,
        service_name: service.service_name,
        booked_appointments: 0,
        max_appointments: 0,
      }));

  const handleEditAppointment = (item: any) => {
    // console.log("Item edit......", item);
    navigate("/edit-appointment", {
      state: {
        appointmentId: item.id,
        mode: "edit",
      },
    });
  };

  const handleInvoiceDocumentClick = async (item: any) => {
    try {
      setAppointmentDataLoading(true);
      // setInvoicePopuopModalOpen(true);
      const res = await apiCallWithToken({ url: `/appointments/${item.id}` });
      if (!res.success) return;
      const {
        appt_id,
        invoice_exists,
        customer,
        appointment_code,
        next_invoice_code,
        make,
        make_model,
        service,
        base_packages,
        addon_packages,
        custom_packages,
        upgrade_packages,
        appointment_packages_sum_pck_cost: totalCost,
      } = res?.data || {};

      if (invoice_exists) {
        navigate(`/invoice/${item.id}`, {
          state: {
            mode: "edit",
          },
        });
      } else {
        const details = {
          appointmentId: appt_id,
          customerName: customer?.customer_name,
          appointmentCode: appointment_code,
          carDetails:
            [make?.make_name, make_model?.model_name]
              .filter(Boolean)
              .join(" ") || "—",
          serviceType: service?.service_name,
          packages: [...base_packages, ...addon_packages, ...custom_packages],
          upgrade_packages: upgrade_packages || [],
          totalCost,
          next_invoice_code: next_invoice_code,
        };
        setAppointmentInfo(details);
        setInvoicePopuopModalOpen(true);
      }
    } catch (error: any) {
    } finally {
      setAppointmentDataLoading(false);
    }
  };

  const handleGotoAppointmentOverview = (item: any) => {
    // console.log("Item......", item);
    navigate("/appointment-overview", {
      state: {
        appointmentId: item.id,
        appointmentCode: item.appointment_code,
      },
    });
  };

  const handleGenerateInvoice = async (values: any) => {
    setModalApiLoading(true);
    try {
      const res = await apiCallWithToken({
        url: "/appointments/generate-invoice",
        method: "POST",
        data: values,
      });

      if (!res.success) return;
      setInvoicePopuopModalOpen(false);
      toast.success(res.message || "Invoice generated successfully");
      navigate(`/invoice/${res?.data?.appt_id}`, {
        state: {
          mode: "edit",
        },
      });
    } catch (error: any) {
    } finally {
      setModalApiLoading(false);
    }
  };

  const handleClickDelete = (apt: any) => {
    setModalInfo({
      id: apt.id,
      open: true,
      title: "Delete appointment?",
    });
  };

  const handleDeleteAppointment = async () => {
    setModalApiLoading(true);
    try {
      const res = await apiCallWithToken({
        url: `/appointments/${modalInfo.id}`,
        method: "DELETE",
      });

      if (!res.success) return;
      setModalInfo(null);
      toast.success(res.message || "Appointment deleted successfully");
      fetchAppointmentsByDate();
    } catch (error: any) {
      toast.error(error.response.data.message || "Failed to delete");
    } finally {
      setModalApiLoading(false);
    }
  };

  const handleCancelModal = () => {
    setModalInfo(null);
  };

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

        const appointmentDates =
          res.data?.appointment_dates ||
          res.data?.data?.appointment_dates ||
          [];

        const dates = new Set<string>();

        appointmentDates.forEach((item: any) => {
          const date = typeof item === "string" ? item : item.appointment_date;

          if (!date) return;

          if (/^\d{2}-\d{2}-\d{4}$/.test(date)) {
            const [day, month, year] = date.split("-");
            dates.add(`${year}-${month}-${day}`);
          } else {
            dates.add(date);
          }
        });

        setEnabledDates(dates);
      } catch (error: any) {
        if (error?.name !== "AbortError") {
          console.error("Failed to fetch appointment dates:", error);
          setEnabledDates(new Set());
        }
      } finally {
        if (!controller.signal.aborted) {
          setDatesLoading(false);
        }
      }
    };

    fetchAppointmentDates();

    return () => controller.abort();
  }, [viewMonth, viewYear]);

  return (
    <section className={styles.appointmentDetailsPage}>
      <div className="row gx-3">
        <div className="col-xl-3 col-lg-3 col-md-12 calendar-column">
          <aside className={styles.dayCalendarCard}>
            <div className={styles.dayCalendarHeader}>
              <button
                type="button"
                className={styles.calendarArrow}
                onClick={handlePrevMonth}
              >
                <ChevronLeft size={15} />
              </button>

              <h4>{monthTitle}</h4>

              <button
                type="button"
                className={styles.calendarArrow}
                onClick={handleNextMonth}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <div className={styles.dayCalendarWeek}>
              <span>M</span>
              <span>T</span>
              <span>W</span>
              <span>T</span>
              <span>F</span>
              <span>S</span>
              <span>S</span>
            </div>

            <div className={styles.dayCalendarGrid}>
              {calendarCells.map((day, index) => {
                if (!day) {
                  return <span key={`empty-${index}`} />;
                }

                const dateKey = makeDateKey(viewYear, viewMonth, day);

                const hasAppointments = enabledDates.has(dateKey);

                const isSelected =
                  day === selectedDay &&
                  viewMonth === selectedMonth &&
                  viewYear === selectedYear;

                let dateClass = "";

                if (!datesLoading) {
                  if (isSelected) {
                    dateClass = styles.calendarSelected;
                  } else if (hasAppointments) {
                    dateClass = styles.calendarHasAppointments;
                  } else {
                    dateClass = styles.calendarNoAppointments;
                  }
                }

                return (
                  <span
                    key={day}
                    role="button"
                    tabIndex={0}
                    className={dateClass}
                    onClick={() => handleSelectDate(day)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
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
          </aside>
        </div>

        <div className="col d-flex flex-column h-100">
          <main className={styles.dayViewContent}>
            <div className={styles.daySummaryCard}>
              <div className={styles.daySummaryTop}>
                <div className={`${styles.dayTitleWrap} flex-row mb-2`}>
                  <button
                    type="button"
                    className={styles.dayNavBtn}
                    onClick={handlePrevDate}
                  >
                    <ChevronLeft size={17} />
                  </button>

                  <h2>{pageTitle}</h2>

                  <button
                    type="button"
                    className={styles.dayNavBtn}
                    onClick={handleNextDate}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>

                {!isContractor && (
                  <button
                    type="button"
                    className={styles.addAppointmentBtn}
                    onClick={handleAddAppointment}
                  >
                    <Plus size={18} />
                    Add
                  </button>
                )}
              </div>

              <div className={styles.serviceSummaryRow}>
                {summaryServices.map((service, index) => {
                  const { booked, max } = getServiceBookedCount(
                    service.service_id,
                  );

                  const lastSlot = max > 0 && max - booked == 1;
                  const isFull = max > 0 && booked >= max;
                  const left = max > 0 ? Math.max(max - booked, 0) : 0;

                  const isOver =
                    (max > 0 && booked > max) || (max === 0 && booked > 0);

                  const overBy = max > 0 ? booked - max : booked;

                  return (
                    <span
                      key={service.service_id}
                      className={styles.serviceStatusItem}
                    >
                      <span
                        className={styles.serviceDot}
                        style={{
                          background:
                            SERVICE_COLORS[service.service_id - 1] || "#9ca3af",
                        }}
                      />
                      {service.service_name}{" "}
                      {/* <strong>{max > 0 ? `${booked}/${max}` : booked}</strong> */}
                      <strong>{`${booked}/${max}`}</strong>
                      {lastSlot ? (
                        <em className={styles.lastBadge}>last slot!</em>
                      ) : isOver ? (
                        <em className={styles.fullBadge}>▲ Over by {overBy}</em>
                      ) : isFull ? (
                        <em className={styles.fullBadge}>Full</em>
                      ) : max > 0 ? (
                        <small>
                          <span>{left} left</span>
                        </small>
                      ) : null}
                    </span>
                  );
                })}
              </div>

              <div className={styles.dayFilterRow}>
                <label className={styles.daySearchBox}>
                  <Search size={16} />

                  <input
                    type="search"
                    placeholder="Search name or phone..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>

                <select
                  className={styles.dayServiceSelect}
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                >
                  <option value="">All Services</option>

                  {services.map((service) => (
                    <option
                      key={service.service_id}
                      value={String(service.service_id)}
                    >
                      {service.service_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className={styles.appointmentTimeline}>
              {loading || !hasFetched ? (
                <div className={styles.cardsGrid}>
                  {[1, 2, 3].map((i) => (
                    <div key={i} className={styles.skeletonCard}>
                      <div
                        className={styles.skeletonLine}
                        style={{ width: "60%", height: 18 }}
                      />
                      <div
                        className={styles.skeletonLine}
                        style={{ width: "40%", height: 14, marginTop: 8 }}
                      />
                      <div
                        className={styles.skeletonLine}
                        style={{ width: "80%", height: 14, marginTop: 12 }}
                      />
                      <div
                        className={styles.skeletonLine}
                        style={{ width: "50%", height: 14, marginTop: 8 }}
                      />
                      <div
                        className={styles.skeletonLine}
                        style={{ width: "30%", height: 14, marginTop: 16 }}
                      />
                    </div>
                  ))}
                </div>
              ) : appointments.length > 0 ? (
                Object.entries(groupedAppointments).map(([time, items]) => {
                  // console.log('Items', items, time)
                  return (
                    <div key={time} className={styles.timelineGroup}>
                      <div className={styles.timelineTime}>{time}</div>

                      <div
                        className={`${styles.appointmentGrid} ${items?.length == 1 ? styles.singleAppointment : ""}`}
                      >
                        {items?.map((item: any) => {
                          return (
                            <article
                              key={item.id}
                              className={`
                            ${styles.appointmentCard}
                            ${getAppointmentCardClass(item.cardType)}
                            ${isContractor ? styles.contractor : ""}
                          `}
                              onClick={() =>
                                handleGotoAppointmentOverview(item)
                              }
                            >
                              <div className="flex-fill">
                                <div className={styles.appointmentCardTop}>
                                  <div>
                                    <h4>{item.customerName}</h4>
                                    {!isContractor ? (
                                      <p>{item.phone}</p>
                                    ) : (
                                      <p className={styles.timeRange}>
                                        <span>{item.time}</span>

                                        {item.pickupTime && (
                                          <>
                                            <span className={styles.arrow}>
                                              →
                                            </span>
                                            <span>{item.pickupTime}</span>
                                          </>
                                        )}
                                      </p>
                                    )}
                                  </div>

                                  <span
                                    className={
                                      item.status === "COMPLETED"
                                        ? styles.completedBadge
                                        : styles.pendingBadge
                                    }
                                    style={
                                      item.statusColor
                                        ? {
                                            color: item.statusColor,
                                            borderColor: item.statusColor,
                                            background: `${item.statusColor}18`,
                                          }
                                        : undefined
                                    }
                                  >
                                    {item.status}
                                  </span>
                                </div>

                                {!isContractor && (
                                  <div className={styles.appointmentMeta}>
                                    <span
                                      className={
                                        item.service.includes("PPF")
                                          ? styles.ppfLabel
                                          : ""
                                      }
                                    >
                                      {item.service}
                                    </span>

                                    <strong>{item.packageName}</strong>
                                  </div>
                                )}

                                {!isContractor && (
                                  <p className={styles.vehicleText}>
                                    {item.vehicle}
                                  </p>
                                )}

                                {/* For Contractor */}
                                {isContractor && (
                                  <p className={styles.vehicleText}>
                                    {item.vehicle}
                                  </p>
                                )}

                                {isContractor && (
                                  <div className={styles.appointmentMeta}>
                                    <span
                                      className={
                                        item.service.includes("PPF")
                                          ? styles.ppfLabel
                                          : ""
                                      }
                                    >
                                      {item.service}
                                    </span>
                                    <strong>{item.packageName}</strong>
                                  </div>
                                )}

                                {/* <p
                                  className={
                                    styles.vehicleText + " " + "line-clamp-2"
                                  }
                                >
                                  {item.comment}
                                </p> */}
                                {(item.showCustomerNote ||
                                  item.showAppointmentNote) && (
                                  <div className={styles.noteList}>
                                    {item.showCustomerNote && (
                                      <div
                                        className={styles.notePill}
                                        title={item.customerNote}
                                      >
                                        <TriangleAlert
                                          size={12}
                                          className={styles.noteIcon}
                                        />
                                        <span className={styles.noteTag}>
                                          CUSTOMER
                                        </span>
                                        <span className={styles.noteText}>
                                          {item.customerNote}
                                        </span>
                                      </div>
                                    )}

                                    {item.showAppointmentNote && (
                                      <div
                                        className={styles.notePill}
                                        title={item.comment}
                                      >
                                        <TriangleAlert
                                          size={12}
                                          className={styles.noteIcon}
                                        />
                                        <span className={styles.noteTag}>
                                          APPOINTMENT
                                        </span>
                                        <span className={styles.noteText}>
                                          {item.comment}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}
                                {item.workOrder && (
                                  <button
                                    type="button"
                                    className={styles.workOrderBtn}
                                  >
                                    ✓ WORK ORDER
                                  </button>
                                )}
                              </div>
                              <div
                                className={`${isContractor ? styles.stretched : ""} ${styles.appointmentFooter} ${isContractor ? "border-0" : ""}`}
                              >
                                <span
                                  className={`${styles[SHOP_STATUS_MAP_CLASS[item?.shopStatus]]}
                                    ${
                                      item.shopStatus == 3
                                        ? styles.forInspection
                                        : ""
                                    }
                                  `}
                                >
                                  {SHOP_STATUS_ICON[item.shopStatus]}
                                  {SHOP_STATUS_MAP[item?.shopStatus]}
                                </span>

                                {!isContractor && (
                                  <div className={styles.cardActions}>
                                    <button
                                      type="button"
                                      title="Edit"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleEditAppointment(item);
                                      }}
                                    >
                                      <Edit2 size={15} />
                                    </button>

                                    <button
                                      type="button"
                                      title={
                                        item?.invoice_exists
                                          ? "View Invoice"
                                          : "Generate Invoice"
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleInvoiceDocumentClick(item);
                                      }}
                                    >
                                      <FileText
                                        className={
                                          item.invoice_exists
                                            ? styles.greenIcon
                                            : ""
                                        }
                                        size={15}
                                      />
                                    </button>

                                    {isAdmin && (
                                      <button
                                        type="button"
                                        title="Delete"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleClickDelete(item);
                                        }}
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className={styles.noAppointmentFound}>
                  <CalendarDays size={30} strokeWidth={1.8} />
                  <p>No appointments for this day</p>
                </div>
              )}
            </div>

            {invoicePopuopModalOpen && (
              <GenerateInvoiceModal
                info={appointmentInfo}
                isOpen={invoicePopuopModalOpen}
                loading={modalApiLoading}
                infoDataLoading={appointmentDataLoading}
                onClose={() => setInvoicePopuopModalOpen(false)}
                onSubmit={handleGenerateInvoice}
              />
            )}

            {modalInfo && modalInfo?.open && (
              <ConfirmModal
                open={modalInfo.open}
                title={modalInfo.title}
                onConfirm={handleDeleteAppointment}
                onCancel={handleCancelModal}
                loading={modalApiLoading}
              />
            )}
          </main>
        </div>
      </div>
    </section>
  );
}
