import { useEffect, useState } from "react";
import styles from "./pages.module.css";
import { apiCallWithToken } from "../axios/apiCall";
import { useNavigate } from "react-router-dom";
import { useRole } from "../hooks/useRole";
import { useScreen } from "../hooks/useScreen";
import { useCalendarContext } from "../context/CalendarContext";

// Types
type MasterService = {
  service_id: number;
  service_name: string;
};

type Appointment = {
  id: number;
  appointment_date: string;
  appointment_drop_time: string;
  appointment_pickup_time: string;
  customer_name: string;
  appt_service_id: number;
  appt_status: number;
  customer?: {
    customer_name?: string;
  };
};

type DayData = {
  appointments: Appointment[];
  services: {
    service_id: number;
    service_name: string;
    booked_appointments: number;
    max_appointments: number;
  }[];
};

// Constants
const DAY_LABELS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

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

const SERVICE_COLORS = ["#9ca3af", "#60a5fa", "#f59e0b"];

const formatTime = (time: string) => {
  // if (!time) return "";
  if (!time || time === "00:00:00") return "";

  const [h, m] = time.split(":");
  const hour = Number(h);
  const ampm = hour >= 12 ? "p" : "a";
  const h12 = hour % 12 || 12;

  return m === "00" ? `${h12}${ampm}` : `${h12}:${m}${ampm}`;
};

export default function CalendarPage() {
  const { isMobile } = useScreen();
  const { isContractor } = useRole();
  const now = new Date();
  const navigate = useNavigate();

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [calendarData, setCalendarData] = useState<Record<string, DayData>>({});
  const [services, setServices] = useState<MasterService[]>([]);
  const [loading, setLoading] = useState(false);
  const { selectedServiceId: selectedServiceIdContext } = useCalendarContext();
  const [selectedServiceId, setSelectedServiceId] = useState("1");

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const res = await apiCallWithToken({
          url: "master-services",
        });

        if (res.success) {
          setServices(res.data ?? []);
        }
      } catch (error) {
        console.error("Failed to fetch master services", error);
      }
    };

    fetchServices();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const fetchAppointments = async () => {
      setLoading(true);

      const mm = String(month + 1).padStart(2, "0");
      const yy = String(year);

      try {
        const res = await apiCallWithToken({
          url: `appointments?month=${mm}&year=${yy}`,
          signal: controller.signal,
        });

        if (res.success) {
          setCalendarData(res.data ?? {});
        }
      } catch (error: any) {
        if (error?.name !== "AbortError") {
          console.error("Failed to fetch appointments", error);
        }
      } finally {
        setLoading(false);
      }
    };

    fetchAppointments();

    return () => {
      controller.abort();
    };
  }, [month, year]);

  const getKey = (day: number) => {
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");

    return `${year}-${mm}-${dd}`;
  };

  const handleNavigate = (day?: number) => {
    if (typeof day === "number") {
      navigate("/new-appointment", {
        state: { day, month, year },
      });
    } else {
      navigate("/new-appointment");
    }
  };

  const handleOpenAppointmentDetails = (day: number) => {
    const selectedDate = getKey(day);

    navigate(`/appointment-details?date=${selectedDate}`);
  };

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setYear(now.getFullYear());
    setMonth(now.getMonth());
  };

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const offset = (firstDayOfWeek + 6) % 7;

  const cells: (number | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const weeks: (number | null)[][] = [];

  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  const getDayData = (day: number) =>
    calendarData[getKey(day)] ?? {
      appointments: [],
      services: [],
    };

  const getAppointmentsForDay = (day: number) => {
    return getDayData(day).appointments;
  };

  const getCountersForDay = (day: number) => {
    const dayData = getDayData(day);

    return services.map((service, i) => {
      const svc = dayData.services.find(
        (x) => x.service_id == service.service_id,
      );

      return {
        service_id: service.service_id,
        color: SERVICE_COLORS[i] ?? "#9ca3af",
        booked: svc?.booked_appointments ?? 0,
        max: svc?.max_appointments ?? 0,
      };
    });
  };

  const getDisplay = (booked: number, max: number) => {
    if (booked > max) {
      return {
        text: "Over",
        type: "over",
      };
    }

    if (booked === max && max > 0) {
      return {
        text: "Full",
        type: "full",
      };
    }

    return {
      text: `${booked}/${max}`,
      type: "normal",
    };
  };

  const renderCounter = (booked: number, max: number, color: string) => {
    const display = getDisplay(booked, max);

    if (display.type === "full") {
      return <span className="mini-badge full">Full</span>;
    }

    if (display.type === "over") {
      return <span className="mini-badge over">⚠ Over</span>;
    }

    return (
      <span className={styles.counter}>
        <span className={styles.dot} style={{ background: color }} />
        {display.text}
      </span>
    );
  };

  const isToday = (day: number) =>
    day === now.getDate() &&
    month === now.getMonth() &&
    year === now.getFullYear();

  const isWeekend = (colIndex: number) => colIndex >= 5;
  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <div className={styles.navGroup}>
          <div className="month-control">
            <button type="button" className={styles.navBtn} onClick={prevMonth}>
              ‹
            </button>

            <span className={styles.monthTitle}>
              {MONTH_NAMES[month].toUpperCase()} {year}
            </span>

            <button type="button" className={styles.navBtn} onClick={nextMonth}>
              ›
            </button>
          </div>

          <button type="button" className={styles.todayBtn} onClick={goToday}>
            Today
          </button>

          {isMobile && !isContractor && (
            <select
              className={`${styles.dayServiceSelect} form-select`}
              value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
            >
              {services?.map((service) => (
                <option
                  key={service.service_id}
                  value={String(service.service_id)}
                >
                  {service.service_name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className={styles.rightGroup}>
          <div className={styles.legend}>
            {services.map((service, i) => (
              <span key={service.service_id} className={styles.legendItem}>
                <span
                  className={styles.legendDot}
                  style={{ background: SERVICE_COLORS[i] ?? "#9ca3af" }}
                />
                {service.service_name}
              </span>
            ))}
          </div>

          {!isContractor && (
            <button
              type="button"
              className={styles.newApptBtn}
              onClick={() => handleNavigate()}
            >
              + New Appointment
            </button>
          )}
        </div>
      </div>
      <div className="table-responsive d-flex flex-fill">
        <div className={`${styles.grid} ${loading ? styles.loading : ""}`}>
          <div className={styles.headerRow}>
            {DAY_LABELS.map((dayLabel, index) => (
              <div
                key={dayLabel}
                className={`${styles.headerCell} ${
                  index >= 5 ? styles.weekendHeader : ""
                }`}
              >
                {dayLabel}
              </div>
            ))}
          </div>
          <div className="d-flex flex-column flex-fill h-100">
            {weeks.map((week, weekIndex) => (
              <div key={weekIndex} className={styles.week}>
                {week.map((day, dayIndex) => {
                  if (!day) {
                    return <div key={dayIndex} className={styles.emptyCell} />;
                  }

                  const appts = getAppointmentsForDay(day);
                  const counters = getCountersForDay(day);
                  const dayServiceIds = getDayData(day).services.map((s) =>
                    Number(s.service_id),
                  );
                  const firstAppt = appts[0];

                  const today = isToday(day);
                  const weekend = isWeekend(dayIndex);

                  const cellDate = new Date(year, month, day);
                  cellDate.setHours(0, 0, 0, 0);

                  const todayDate = new Date();
                  todayDate.setHours(0, 0, 0, 0);

                  return (
                    <div
                      key={dayIndex}
                      role="button"
                      tabIndex={0}
                      className={`
                        ${styles.cell}
                        ${today ? styles.todayCell : ""}
                        ${weekend ? styles.weekendCell : ""}
                      `}
                      onClick={() => handleOpenAppointmentDetails(day)}
                      onKeyDown={(e) => {
                        if (e.currentTarget !== e.target) return;

                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleOpenAppointmentDetails(day);
                        }
                      }}
                    >
                      <div className={styles.dayNumWrap}>
                        {today ? (
                          <span className={styles.todayNum}>{day}</span>
                        ) : (
                          <span
                            className={`${styles.dayNum} ${
                              weekend ? styles.weekendNum : ""
                            }`}
                          >
                            {day}
                          </span>
                        )}

                        {!isContractor && (
                          <button
                            type="button"
                            className={styles.addBtn}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleNavigate(day);
                            }}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                            }}
                          >
                            +
                          </button>
                        )}
                      </div>

                      {firstAppt && (
                        <div
                          className={`
                            ${styles.apptRow}
                            ${firstAppt.appt_status === 4 ? styles.cancelled : ""}
                          `}
                        >
                          {formatTime(firstAppt.appointment_pickup_time) ||
  formatTime(firstAppt.appointment_drop_time)}{" "}
                          {/* {formatTime(firstAppt.appointment_drop_time)}{" "} */}
                          {firstAppt?.customer?.customer_name ||
                            firstAppt.customer_name ||
                            "NA"}
                        </div>
                      )}

                      <div className={styles.counters}>
                        {/* {counters
                          .filter(({ service_id }) => {
                            // Existing contractor filter
                            if (isContractor && [2, 3].includes(service_id)) {
                              return false;
                            }

                            // On mobile show only the selected service
                            if (isMobile) {
                              return service_id === Number(selectedServiceId);
                            }

                            return true;
                          })
                          .map(({ service_id, booked, max, color }) => (
                            <span className="flex-fill" key={service_id}>
                              {renderCounter(booked, max, color)}
                            </span>
                          ))} */}

                        {counters
                          .filter(({ service_id }) => {
                            // Contractor: show only the selected service
                            // if (isContractor) {
                            //   return service_id === Number(selectedServiceIdContext);
                            // }
                            if (isContractor) {
                              return dayServiceIds.includes(Number(service_id));
                            }

                            // Non-contractor on mobile: show only the selected service
                            if (isMobile) {
                              return service_id === Number(selectedServiceId);
                            }

                            // Desktop (non-contractor): show all services
                            return true;
                          })
                          .map(({ service_id, booked, max, color }) => (
                            <span className="flex-fill" key={service_id}>
                              {renderCounter(booked, max, color)}
                            </span>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
