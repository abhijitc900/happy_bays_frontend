import { useEffect, useState } from "react";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./settings.module.css";
import { toast } from "sonner";

const MONTHS = [
  { label: "Jan", value: "01" },
  { label: "Feb", value: "02" },
  { label: "Mar", value: "03" },
  { label: "Apr", value: "04" },
  { label: "May", value: "05" },
  { label: "Jun", value: "06" },
  { label: "Jul", value: "07" },
  { label: "Aug", value: "08" },
  { label: "Sep", value: "09" },
  { label: "Oct", value: "10" },
  { label: "Nov", value: "11" },
  { label: "Dec", value: "12" },
];

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - 1 + i);

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

type Service = {
  service_id: number;
  service_name: string;
};

type EventDay = {
  id: number;
  date: string;
  no_of_events: string;
  service_id: string;
};

interface Props {
  month: string;
  year: string;
  events: EventDay[];
  services: Service[];
  activeServiceId: number | null;
  onSyncDone: () => void;
}

export default function EventSidebar({
  month,
  year,
  events,
  activeServiceId,
  onSyncDone,
}: Props) {
  const [syncMonth, setSyncMonth] = useState(month);
  const [syncYear, setSyncYear] = useState(year);

  // Keep as string while typing
  const [syncMaxAppointment, setSyncMaxAppointment] = useState("10");

  const [syncWeekdays, setSyncWeekdays] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  useEffect(() => {
    setSyncMonth(month);
    setSyncYear(year);
  }, [month, year]);

  const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
  const firstDayOfWeek = new Date(`${year}-${month}-01`).getDay();
  const offset = (firstDayOfWeek + 6) % 7;

  const calCells: (number | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const monthLabel =
    MONTHS.find((m) => m.value === month)?.label?.toUpperCase() ?? "";

  const today = new Date();

  const isToday = (day: number) =>
    today.getFullYear() === Number(year) &&
    today.getMonth() + 1 === Number(month) &&
    today.getDate() === day;

  const toggleWeekday = (day: string) => {
    setSyncWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const saveMultipleDay = async () => {
    if (!activeServiceId) {
      toast.error("Select service first");
      return;
    }

    if (syncWeekdays.length === 0) {
      toast.error("Select at least one day");
      return;
    }

    if (syncMaxAppointment === "") {
      toast.error("Please enter max appointments.");
      return;
    }

    const noOfEvents = Number(syncMaxAppointment);

    if (Number.isNaN(noOfEvents)) {
      toast.error("Please enter a valid max appointment value.");
      return;
    }

    setSyncing(true);

    try {
      const res = await apiCallWithToken({
        url: "/events/update-multiple",
        method: "POST",
        data: {
          month: Number(syncMonth),
          year: Number(syncYear),
          days: syncWeekdays,
          service_id: activeServiceId,
          no_of_events: noOfEvents,
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update events.");
        return;
      }

      toast.success(res.message || "Events updated successfully");

      setSyncMaxAppointment("");
      setSyncWeekdays([]);
      onSyncDone();
    } catch (error: any) {
      const errors = error.response?.data?.errors as Record<string, string[]>;

      if (errors) {
        const firstMessage = Object.values(errors)[0]?.[0];
        toast.error(firstMessage || "Something went wrong.");
      } else {
        toast.error("Something went wrong.");
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="position-sticky top-0">
      <div className={styles.calCard}>
        <div className={styles.calHeader}>
          <span className={styles.calTitle}>
            {monthLabel} {year}
          </span>
        </div>

        <div className={styles.calGrid}>
          {DAY_LABELS.map((d, i) => (
            <span key={i} className={styles.calDayLabel}>
              {d}
            </span>
          ))}

          {calCells.map((day, i) => (
            <span
              key={i}
              className={`
                ${styles.calCell}
                ${!day ? styles.calEmpty : ""}
                ${day && isToday(day) ? styles.calToday : ""}
              `}
            >
              {day ?? ""}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.syncCard}>
        <h3 className={styles.syncTitle}>SYNC MULTIPLE</h3>

        <div className={styles.syncField}>
          <span className={styles.syncLabel}>MONTH &amp; YEAR</span>

          <div className={styles.syncRow}>
            <select
              className={styles.select}
              value={syncMonth}
              onChange={(e) => setSyncMonth(e.target.value)}
            >
              {MONTHS.map((m) => (
                <option
                  key={m.value}
                  value={m.value}
                  disabled={
                    Number(syncYear) === currentYear &&
                    Number(m.value) < currentMonth
                  }
                >
                  {m.label}
                </option>
              ))}
            </select>

            <select
              className={styles.select}
              value={syncYear}
              onChange={(e) => setSyncYear(e.target.value)}
            >
              {YEARS.map((y) => (
                <option key={y} value={y} disabled={y < currentYear}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.syncField}>
          <span className={styles.syncLabel}>MAX APPOINTMENTS</span>

          <input
            type="number"
            min={0}
            max={9999}
            inputMode="numeric"
            className={styles.maxInput}
            style={{ textAlign: "center", width: "100%" }}
            value={syncMaxAppointment}
            placeholder="0"
            onKeyDown={(e) => {
              if (["e", "E", "+", "-", "."].includes(e.key)) {
                e.preventDefault();
              }
            }}
            onChange={(e) => {
              let value = e.target.value;

              value = value.replace(/\D/g, "");
              value = value.slice(0, 4);
              value = value.replace(/^0+(?=\d)/, "");

              setSyncMaxAppointment(value);
            }}
          />
        </div>

        <div className={styles.syncField}>
          <span className={styles.syncLabel}>APPLY TO WEEKDAYS</span>

          <div className={styles.weekdayList}>
            {WEEKDAYS.map((d) => (
              <label key={d} className={styles.weekdayRow}>
                <input
                  type="checkbox"
                  checked={syncWeekdays.includes(d)}
                  onChange={() => toggleWeekday(d)}
                />
                <span>{d}</span>
              </label>
            ))}
          </div>
        </div>

        <button
          type="button"
          className={styles.saveBtn}
          disabled={syncing || syncWeekdays.length === 0}
          onClick={saveMultipleDay}
          style={{ width: "100%", justifyContent: "center", marginTop: 8 }}
        >
          {syncing ? "Applying…" : "Apply"}
        </button>
      </div>
    </div>
  );
}
