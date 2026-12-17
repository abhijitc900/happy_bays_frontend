import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ListChecks,
  TriangleAlert,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import styles from "./dailyBrief.module.css";
import { apiCallWithToken } from "../axios/apiCall";

type ApiNote = {
  type: "customer" | "appointment" | string;
  text: string;
  is_highlighted: boolean;
  updated_at: string | null;
};

type ApiAppointment = {
  appointment_id: number;
  appointment_code: string;
  appointment_date: string;
  drop_off_time: string | null;
  pick_up_time: string | null;
  customer: {
    customer_id: number;
    name: string;
  };
  service: {
    service_id: number;
    name: string;
  };
  vehicle: {
    year: string;
    make: string;
    model: string;
  } | null;
  updated_by: string | null;
  notes: ApiNote[];
};

type DailyBriefData = {
  date: string;
  summary: {
    total_appointments: number;
    appointments_with_notes: number;
    total_notes: number;
    customer_notes: number;
  };
  appointments: ApiAppointment[];
};

const formatDateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatTime = (time: string | null) => {
  if (!time || time === "00:00:00") return "—";

  const [hours, minutes] = time.split(":");
  const hour = Number(hours);

  if (Number.isNaN(hour) || !minutes) return "—";

  const period = hour >= 12 ? "PM" : "AM";

  return `${hour % 12 || 12}:${minutes} ${period}`;
};

const formatUpdatedDate = (date: string | null) => {
  if (!date) return "";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) return "";

  return parsedDate.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const DailyBriefSkeleton = () => {
  return (
    <>
      {[1, 2, 3].map((item) => (
        <article key={item} className={styles.card}>
          <div className={styles.timeCol}>
            <div className={styles.skeletonTime} />
            <div className={styles.skeletonSmall} />
          </div>

          <div className={styles.body}>
            <div className={styles.bodyTop}>
              <div className={styles.bodyInfo}>
                <div className={styles.nameRow}>
                  <div className={styles.skeletonName} />
                  <div className={styles.skeletonBadge} />
                </div>

                <div className={styles.meta}>
                  <div className={styles.skeletonMeta} />
                  <div className={styles.skeletonMeta} />
                </div>
              </div>

              <div className={styles.skeletonButton} />
            </div>

            <div className={styles.notes}>
              <div className={styles.skeletonNote}>
                <div className={styles.skeletonNoteTitle} />
                <div className={styles.skeletonNoteText} />
                <div className={styles.skeletonNoteTextShort} />
                <div className={styles.skeletonNoteFooter} />
              </div>
            </div>
          </div>
        </article>
      ))}
    </>
  );
};

export default function DailyBrief() {
  const [date, setDate] = useState<Date>(() => new Date());
  const [briefData, setBriefData] = useState<DailyBriefData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();

  const selectedDate = formatDateInput(date);

  const handleGotoAppointmentOverview = (item: ApiAppointment) => {
    navigate("/appointment-overview", {
      state: {
        appointmentId: item.appointment_id,
        appointmentCode: item.appointment_code,
      },
    });
  };

  useEffect(() => {
    const controller = new AbortController();

    const fetchDailyBrief = async () => {
      setLoading(true);
      setError("");

      try {
        const res = await apiCallWithToken({
          url: `/daily-brief?date=${selectedDate}`,
          signal: controller.signal,
        });

        if (!res?.success) {
          throw new Error(res?.message || "Unable to load Daily Brief.");
        }

        const responseData = res.data?.data ?? res.data;

        setBriefData(responseData);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;

        console.error("Daily Brief API Error:", err);

        setBriefData(null);

        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading Daily Brief."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchDailyBrief();

    return () => {
      controller.abort();
    };
  }, [selectedDate]);

  const shiftDay = (delta: number) => {
    setDate((previousDate) => {
      const nextDate = new Date(previousDate);
      nextDate.setDate(nextDate.getDate() + delta);
      return nextDate;
    });
  };

  const handleDateChange = (value: string) => {
    if (!value) return;

    const [year, month, day] = value.split("-").map(Number);

    setDate(new Date(year, month - 1, day));
  };

  const handleToday = () => {
    setDate(new Date());
  };

  const dayLabel = date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const appointments = briefData?.appointments ?? [];
  const summary = briefData?.summary;

  // Show only appointments having at least one note.
  const appointmentsWithNotes = appointments.filter(
    (item) => (item.notes ?? []).length > 0
  );

  return (
    <div className={styles.page}>
      <section className={styles.headerCard}>
        <div className={styles.headerTop}>
          <div className={styles.titleBlock}>
            <div className={styles.titleRow}>
              <span className={styles.titleIcon}>
                <ListChecks size={20} />
              </span>

              <h1 className={styles.title}>Daily Brief</h1>
            </div>

            <p className={styles.subtitle}>
              Everything the team needs to know before the first vehicle arrives.
            </p>
          </div>

          <div className={styles.dateControls}>
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Previous day"
              onClick={() => shiftDay(-1)}
            >
              <ChevronLeft size={16} />
            </button>

            <input
              type="date"
              className={styles.dateInput}
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              aria-label="Select date"
            />

            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Next day"
              onClick={() => shiftDay(1)}
            >
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              className={styles.todayBtn}
              onClick={handleToday}
            >
              Today
            </button>
          </div>
        </div>

        <div className={styles.statsBar}>
          <strong className={styles.statsDay}>{dayLabel}</strong>

          <span className={styles.divider} aria-hidden="true" />

          <span className={styles.stat}>
            <b>{summary?.appointments_with_notes ?? 0}</b> appointments with notes
          </span>

          <span className={styles.stat}>
            <b>{summary?.total_notes ?? 0}</b> total notes
          </span>

          <span className={styles.stat}>
            <b className={styles.statBlue}>{summary?.customer_notes ?? 0}</b>{" "}
            customer notes
          </span>
        </div>
      </section>

      <div className={styles.list}>
        {loading && <DailyBriefSkeleton />}

        {!loading && error && <div className={styles.errorState}>{error}</div>}

        {!loading && !error && appointmentsWithNotes.length === 0 && (
          <div className={styles.emptyCard}>
            <ListChecks
              size={28}
              strokeWidth={1.75}
              className={styles.emptyIcon}
            />

            <p className={styles.emptyTitle}>No internal notes for this date</p>

            <p className={styles.emptySub}>
              Cancelled appointments are excluded.
            </p>
          </div>
        )}

        {!loading &&
          !error &&
          appointmentsWithNotes.map((item) => {
            const notes = item.notes ?? [];

            const customerNotes = notes.filter(
              (note) => note.type === "customer"
            );

            const appointmentNotes = notes.filter(
              (note) => note.type === "appointment"
            );

            // Highlight card + time column only if a customer OR
            // appointment note has is_highlighted = true.
            const hasHighlightedNote = [
              ...customerNotes,
              ...appointmentNotes,
            ].some((note) => note.is_highlighted === true);

            const vehicle = item.vehicle
              ? [
                  item.vehicle.year,
                  item.vehicle.make?.trim(),
                  item.vehicle.model?.trim(),
                ]
                  .filter(Boolean)
                  .join(" ")
              : "";

            const updatedBy = item.updated_by?.trim();
            const serviceName = item.service?.name?.toLowerCase();

            return (
              <article
                key={item.appointment_id}
                className={`${styles.card} ${
                  hasHighlightedNote ? styles.highlightedCard : ""
                }`}
              >
                {/* Drop-off time */}
                <div
                  className={`${styles.timeCol} ${
                    hasHighlightedNote ? styles.highlightedTimeCol : ""
                  }`}
                >
                  <span className={styles.time}>
                    {formatTime(item.drop_off_time)}
                  </span>

                  <span className={styles.timeLabel}>Drop-off</span>
                </div>

                <div className={styles.body}>
                  <div className={styles.bodyTop}>
                    <div className={styles.bodyInfo}>
                      <div className={styles.nameRow}>
                        <h2 className={styles.customer}>
                          {item.customer?.name || "Unknown Customer"}
                        </h2>

                        <span
                          className={`${styles.serviceBadge} ${
                            serviceName === "ppf"
                              ? styles.servicePpf
                              : serviceName === "window tinting"
                              ? styles.serviceWindowTinting
                              : ""
                          }`}
                        >
                          {item.service?.name || ""}
                        </span>
                      </div>

                      <div className={styles.meta}>
                        {vehicle && <span>{vehicle}</span>}

                        <span className={styles.metaPickup}>
                          Pickup {formatTime(item.pick_up_time)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={styles.openBtn}
                      onClick={() => handleGotoAppointmentOverview(item)}
                    >
                      Open Appointment
                    </button>
                  </div>

                  <div
                    className={`${styles.notes} ${
                      customerNotes.length > 0 && appointmentNotes.length > 0
                        ? styles.notesTwo
                        : ""
                    }`}
                  >
                    {/* Customer notes */}
                    {customerNotes.map((note, index) => (
                      <div
                        key={`customer-${item.appointment_id}-${index}`}
                        className={`${styles.customerNote} ${
                          note.is_highlighted ? styles.highlightedNote : ""
                        }`}
                      >
                        <div className={styles.noteHead}>
                          <span className={styles.noteTitle}>
                            <TriangleAlert
                              size={12}
                              className={styles.warnIcon}
                            />
                            Customer note
                          </span>

                          {note.is_highlighted && (
                            <span className={styles.highlightLabel}>
                              Carries forward
                            </span>
                          )}
                        </div>

                        <p className={styles.noteText}>{note.text}</p>

                        <span className={styles.noteFoot}>
                          {updatedBy ? `Last updated by ${updatedBy}` : ""}

                          {note.updated_at
                            ? ` · ${formatUpdatedDate(note.updated_at)}`
                            : ""}
                        </span>
                      </div>
                    ))}

                    {/* Appointment notes */}
                    {appointmentNotes.map((note, index) => (
                      <div
                        key={`appointment-${item.appointment_id}-${index}`}
                        className={`${styles.appointmentNote} ${
                          note.is_highlighted ? styles.highlightedNote : ""
                        }`}
                      >
                        <div className={styles.noteHead}>
                          <span className={styles.apptTitle}>
                            Appointment note
                          </span>
                        </div>

                        <p className={styles.noteText}>{note.text}</p>

                        <span className={styles.noteFoot}>
                          {updatedBy ? `Last updated by ${updatedBy}` : ""}

                          {note.updated_at
                            ? ` · ${formatUpdatedDate(note.updated_at)}`
                            : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
      </div>
    </div>
  );
}