type DateFormat =
  | "DD-MM-YYYY"
  | "MM-DD-YYYY"
  | "YYYY-MM-DD"
  | "DD/MM/YYYY"
  | "MMM DD, YYYY"
  | "MMMM DD, YYYY"
  | "DD MMM YYYY"
  | "MMM DD YYYY";

export const formatDate = (
  date?: string | Date | number | null,
  format: DateFormat = "DD-MM-YYYY",
): string => {
  if (date === null || date === undefined || date === "") return "";

  let day: string;
  let month: string;
  let year: string;


  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split("-");
    day = d;
    month = m;
    year = y;
  } else {
    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) return "";

    day = String(parsedDate.getDate()).padStart(2, "0");
    month = String(parsedDate.getMonth() + 1).padStart(2, "0");
    year = String(parsedDate.getFullYear());
  }

  const monthIndex = Number(month) - 1;

  const shortMonth = new Date(2000, monthIndex, 1)
    .toLocaleString("en-US", { month: "short" });

  const fullMonth = new Date(2000, monthIndex, 1)
    .toLocaleString("en-US", { month: "long" });

  const formats: Record<DateFormat, string> = {
    "DD-MM-YYYY": `${day}-${month}-${year}`,
    "MM-DD-YYYY": `${month}-${day}-${year}`,
    "YYYY-MM-DD": `${year}-${month}-${day}`,
    "DD/MM/YYYY": `${day}/${month}/${year}`,
    "MMM DD, YYYY": `${shortMonth} ${day}, ${year}`,
    "MMMM DD, YYYY": `${fullMonth} ${day}, ${year}`,
    "DD MMM YYYY": `${day} ${shortMonth} ${year}`,
    "MMM DD YYYY": `${shortMonth} ${day} ${year}`,
  };

  return formats[format];
};

export const isTodayOrFuture = (date: any) => {
  if (!date) return false;

  const selected = new Date(date);
  const today = new Date();

  selected.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);

  return selected >= today;
};

export const formatReminderTime = (date?: string) => {
  if (!date) return "";

  const d = new Date(date.replace(" ", "T"));

  const monthDay = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(d);

  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);

  return `Sent • ${monthDay} · ${time}`;
};
