import { useEffect, useState, useCallback } from "react";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./settings.module.css";
import { Save } from "lucide-react";
import EventSidebar from "./EventSideBar";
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

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - 1 + i);

const DAY_NAMES = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

type Service = { service_id: number; service_name: string };
type EventDay = {
  id: number;
  date: string;
  no_of_events: string;
  service_id: string;
};

export default function EventManager() {
  const now = new Date();

  // Filters
  const [services, setServices] = useState<Service[]>([]);
  const [activeServiceId, setActiveServiceId] = useState<number | null>(null);
  const [month, setMonth] = useState(
    String(now.getMonth() + 1).padStart(2, "0"),
  );
  const [year, setYear] = useState(String(now.getFullYear()));

  // Event data
  const [events, setEvents] = useState<EventDay[]>([]);
  const [localValues, setLocalValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [savingDate, setSavingDate] = useState<string | null>(null);

  // Load services from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem("master-services");
      const parsed: Service[] = raw ? JSON.parse(raw) : [];
      setServices(parsed);
      if (parsed.length > 0) setActiveServiceId(parsed[0].service_id);
    } catch {
      setServices([]);
    }
  }, []);

  // Fetch events
  const fetchEvents = useCallback(async () => {
    if (!activeServiceId) return;
    setLoading(true);
    try {
      const res = await apiCallWithToken({
        url: `events?service_id=${activeServiceId}&month=${month}&year=${year}`,
      });
      if (!res.success) return;

      const data: EventDay[] = res.data ?? [];
      setEvents(data);
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
      // seed local input values from API
      const vals: Record<string, string> = {};

      data.forEach((e) => {
        vals[e.date] = e.no_of_events ? String(Number(e.no_of_events)) : "";
      });
      setLocalValues(vals);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [activeServiceId, month, year]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Save single day
  const saveDay = async (date: string) => {
    const value = localValues[date];

    if (value === undefined || value === "") {
      toast.dismiss();
      toast.error("Please enter number of appointments.");
      return;
    }

    const noOfEvents = Number(value);

    if (Number.isNaN(noOfEvents)) {
      toast.dismiss();
      toast.error("Please enter a valid number.");
      return;
    }

    setSavingDate(date);

    try {
      const [year, month, day] = date?.split("-");

      const res = await apiCallWithToken({
        url: "events/update",
        method: "POST",
        data: {
          month: Number(month),
          year: Number(year),
          day: Number(day),
          service_id: activeServiceId,
          no_of_events: Number(localValues[date] || 0),
        },
      });

      if (!res.success) return;
      toast.success(res.message || "Event updated successfully");
      // update local events cache
      setEvents((prev) =>
        prev.map((e) =>
          e.date === date
            ? { ...e, no_of_events: String(localValues[date] ?? 0) }
            : e,
        ),
      );
      fetchEvents();
    } catch (error: any) {
      const errors = error.response?.data?.errors as Record<string, string[]>;

      if (errors) {
        const firstMessage = Object.values(errors)[0]?.[0];
        toast.error(firstMessage);
      }
    } finally {
      setSavingDate(null);
    }
  };

  // Build days list for selected month/year
  const daysInMonth = new Date(Number(year), Number(month), 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const dateStr = `${year}-${month}-${String(d).padStart(2, "0")}`;
    const dayName = DAY_NAMES[new Date(dateStr).getDay()];
    const event = events.find((e) => e.date === dateStr);
    return { date: dateStr, day: d, dayName, event };
  });

  const monthLabel = MONTHS.find((m) => m.value === month)?.label ?? "";

  return (
    <div className="row gx-2 gx-xl-3">
      {/* LEFT PANEL */}
      <div className="col-xl-9 col-lg-9 col-md-9 col-sm-6 col-12 package-col">
        <div className={styles.left}>
          {/* Header */}
          <div className={styles.packageGroupHeaderOuter}>
            <div
              className={`${styles.header} flex-column flex-xl-row align-items-start align-items-xl-center gap-3`}
            >
              <div className="d-flex gap-3">
                <h2 className={`${styles.title} align-self-center m-0`}>
                  Event Manager
                </h2>
                {/* Month selector */}
                <select
                  className={styles.select}
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {/* Year selector */}
                <select
                  className={styles.select}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {/* Service tabs from localStorage */}
              {/* <div className="role-tabs">
                {services.map((s) => (
                  <button
                    key={s.service_id}
                    type="button"
                    className={`${styles.serviceTab} ${activeServiceId === s.service_id ? styles.serviceTabActive : ""}`}
                    onClick={() => setActiveServiceId(s.service_id)}
                  >
                    {s.service_name}
                  </button>
                ))}
              </div> */}
              <div className={styles.tabGroup}>
                {services.map((tab) => (
                  <button
                    key={tab.service_id}
                    className={
                      activeServiceId === tab.service_id
                        ? styles.tabActive
                        : styles.tab
                    }
                    onClick={() => setActiveServiceId(tab.service_id)}
                    type="button"
                  >
                    {tab.service_name}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {/* Days list */}
          <div className={styles.daysList}>
            {loading
              ? Array.from({ length: 7 }).map((_, index) => (
                  <div key={index} className={styles.dayCard}>
                    <div
                      className={`${styles.skeleton} ${styles.skeletonBadge}`}
                    />

                    <div
                      className={`${styles.skeleton} ${styles.skeletonDayName}`}
                    />

                    <div
                      className={`${styles.skeleton} ${styles.skeletonLabel}`}
                    />

                    <div
                      className={`${styles.skeleton} ${styles.skeletonInput}`}
                    />

                    <div
                      className={`${styles.skeleton} ${styles.skeletonButton}`}
                    />
                  </div>
                ))
              : days.map(({ date, day, dayName }) => (
                  <div key={date} className={styles.dayCard}>
                    <div className="d-flex gap-2 w-100 align-items-center justify-content-between justify-content-xl-end">
                      <div className="d-flex gap-2 align-items-center">
                        {/* Date badge */}
                        <div className={styles.dateBadge}>
                          <span className={styles.dateBadgeMonth}>
                            {monthLabel.toUpperCase()}
                          </span>
                          <span className={styles.dateBadgeDay}>{day}</span>
                        </div>

                        {/* Day name */}
                        <span className={styles.dayName}>{dayName}</span>
                      </div>

                      {/* Max appointments */}
                      <span className={styles.maxLabel}>Max appointments</span>
                    </div>
                    <div className="d-flex gap-2 justify-content-between w-100 justify-content-xl-end">
                      <input
                        type="number"
                        min={0}
                        max={9999}
                        inputMode="numeric"
                        className={styles.maxInput}
                        value={localValues[date] ?? ""}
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
                          setLocalValues((prev) => ({
                            ...prev,
                            [date]: value,
                          }));
                        }}
                      />

                      {/* Save button */}
                      <button
                        type="button"
                        className={`${styles.saveBtn} d-inline-flex flex-initial`}
                        disabled={savingDate === date}
                        onClick={() => saveDay(date)}
                      >
                        <Save size={13} />
                        {savingDate === date ? "Saving…" : "Save"}
                      </button>
                    </div>
                  </div>
                ))}
          </div>
        </div>
      </div>
      {/* RIGHT PANEL */}
      <div className="col-xl-3 col-lg-3 col-md-3 col-sm-6 col-12 add-package-col">
        <EventSidebar
          month={month}
          year={year}
          events={events}
          services={services}
          activeServiceId={activeServiceId}
          onSyncDone={fetchEvents}
        />
      </div>
    </div>
  );
}
