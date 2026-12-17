import { useEffect, useMemo, useState } from "react";
import styles from "./ShiftReport.module.css";
import { apiCallWithToken } from "../../axios/apiCall";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";

type FilterMode = "single" | "month";

type ServiceOption = {
  label: string;
  value: string;
};

type ApiSummary = {
  gstPercent: string;
  totalGrossAmount: number;
  totalGstAmount: number;
};

const MONTHS = [
  { label: "January", value: 1 },
  { label: "February", value: 2 },
  { label: "March", value: 3 },
  { label: "April", value: 4 },
  { label: "May", value: 5 },
  { label: "June", value: 6 },
  { label: "July", value: 7 },
  { label: "August", value: 8 },
  { label: "September", value: 9 },
  { label: "October", value: 10 },
  { label: "November", value: 11 },
  { label: "December", value: 12 },
];

const getToday = () => {
  return new Date().toISOString().slice(0, 10);
};

const currentDate = new Date();
const currentYear = currentDate.getFullYear();
const currentMonth = currentDate.getMonth() + 1;

const YEARS = Array.from({ length: 8 }, (_, index) => currentYear - 4 + index);

const formatMoney = (amount?: number | string) => {
  const value = Number(amount || 0);

  if (Number.isNaN(value)) {
    return "$0.00";
  }

  return `$${value.toFixed(2)}`;
};

const getMonthName = (month: number) => {
  return MONTHS.find((item) => item.value === Number(month))?.label || "";
};

const getMonthFirstDate = (year: number, month: number) => {
  return `${year}-${String(month).padStart(2, "0")}-01`;
};
//invoice number
const getInvoiceNumber = (row: any) => {
  return (
    row.invoice?.invoice_code ||
    row.invoice?.invoice_id ||
    row.invoice_code ||
    row.invoice_id ||
    row.appt_id ||
    "—"
  );
};

// const getDate = (row: any) => {
//   return (
//     row.appointment?.appointment_date ||
//     row.appointment_date ||
//     row.invoice?.invoice_date ||
//     row.invoice_date ||
//     "—"
//   );
// };
const getDate = (row: any) => {
  return row.invoice_date || "—";
};

const getTotalCost = (row: any) => {
  return (
    row.invoice?.gross_total ||
    row.total_gross_amount ||
    row.gross_total ||
    row.total ||
    0
  );
};

const getEmployeeCode = (row: any) => {
  const firstName = row.booked_by?.emp_fname || "";
  const lastName = row.booked_by?.emp_lname || "";
  const fullName = `${firstName} ${lastName}`.trim();

  if (!fullName) {
    return "—";
  }

  return fullName.charAt(0).toUpperCase();
};

//invoice packages
const getPackages = (row: any) => {
  const packages =
    row.invoice?.invoice_packages ||
    row.invoice_packages ||
    row.appointment_packages ||
    [];

  if (!Array.isArray(packages) || packages.length === 0) {
    return [];
  }

  return packages.map((item: any) => {
    const name =
      item.invoice_package_name ||
      item.package_name ||
      item.pck_name ||
      item.name ||
      "—";

    const type =
      item.invoice_package_type || item.package_type || item.pck_type || "";

    const cost =
      item.invoice_package_cost ||
      item.package_cost ||
      item.pck_cost ||
      item.cost ||
      item.total ||
      0;

    return {
      name: type ? `${name} ${type}` : name,
      cost,
    };
  });
};

function ShiftReportSkeletonRows() {
  return (
    <>
      {Array.from({ length: 8 }).map((_, index) => (
        <tr key={`shift-report-skeleton-${index}`}>
          <td>
            <Skeleton width={90} height={14} />
          </td>

          <td>
            <Skeleton width={65} height={14} />
          </td>

          <td>
            <div className={styles.skeletonPackageCell}>
              <Skeleton width={280} height={14} />
              {index % 2 === 0 && <Skeleton width={180} height={14} />}
            </div>
          </td>

          <td className={styles.rightText}>
            <Skeleton width={80} height={14} style={{ marginLeft: "auto" }} />
          </td>

          <td className={styles.centerText}>
            <span className={styles.skeletonEmpWrap}>
              <Skeleton width={24} height={18} borderRadius={5} />
            </span>
          </td>
        </tr>
      ))}
    </>
  );
}

export default function ShiftReport() {
  const [filterMode, setFilterMode] = useState<FilterMode>("month");

  const [selectedDate, setSelectedDate] = useState(getToday());
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [serviceId, setServiceId] = useState("");

  const [services, setServices] = useState<ServiceOption[]>([]);
  const [rows, setRows] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [hasFetched, setHasFetched] = useState(false);

  const [apiSummary, setApiSummary] = useState<ApiSummary>({
    gstPercent: "5%",
    totalGrossAmount: 0,
    totalGstAmount: 0,
  });

  const fetchServices = async () => {
    try {
      const res = await apiCallWithToken({
        url: "master-services",
      });

      if (!res.success) {
        setServices([]);
        return;
      }

      const list = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.data)
          ? res.data.data
          : [];

      const options = list.map((item: any) => ({
        label: item.service_name,
        value: String(item.service_id),
      }));

      setServices(options);
    } catch (error) {
      console.error("Failed to fetch master services:", error);
      setServices([]);
    }
  };

  const fetchShiftReport = async (signal?: AbortSignal) => {
    setLoading(true);
    setHasFetched(false);

    try {
      const selectedDateObj = new Date(selectedDate);

      const apiYear =
        filterMode === "single" && !Number.isNaN(selectedDateObj.getTime())
          ? selectedDateObj.getFullYear()
          : selectedYear;

      const apiMonth =
        filterMode === "single" && !Number.isNaN(selectedDateObj.getTime())
          ? selectedDateObj.getMonth() + 1
          : selectedMonth;

      const apiDate =
        filterMode === "single"
          ? selectedDate
          : getMonthFirstDate(apiYear, apiMonth);

      const params = new URLSearchParams();

      params.set("year", String(apiYear));
      params.set("month", String(apiMonth));
      filterMode == 'single' && params.set("date", apiDate);
      params.set("service_id", serviceId);

      const res = await apiCallWithToken({
        url: `appointments/shift-report?${params.toString()}`,
        signal,
      });

      if (!res.success) {
        setRows([]);
        setApiSummary({
          gstPercent: "5%",
          totalGrossAmount: 0,
          totalGstAmount: 0,
        });
        return;
      }

      const originalData =
        res.data?.original || res.data?.data?.original || res.data || {};

      setRows(Array.isArray(originalData.reports) ? originalData.reports : []);

      setApiSummary({
        gstPercent: originalData.gst_percent || "5%",
        totalGrossAmount: Number(originalData.total_gross_amount || 0),
        totalGstAmount: Number(originalData.total_gst_amount || 0),
      });
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Failed to fetch shift report:", error);

        setRows([]);
        setApiSummary({
          gstPercent: "5%",
          totalGrossAmount: 0,
          totalGstAmount: 0,
        });
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setHasFetched(true);
      }
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    fetchShiftReport(controller.signal);

    return () => {
      controller.abort();
    };
  }, [filterMode, selectedDate, selectedMonth, selectedYear, serviceId]);

  const summary = useMemo(() => {
    const totalRevenue = Number(apiSummary.totalGrossAmount || 0);
    const gst = Number(apiSummary.totalGstAmount || 0);
    const subtotal = totalRevenue - gst;

    return {
      transactions: rows.length,
      subtotal,
      gst,
      totalRevenue,
    };
  }, [rows, apiSummary]);

  const selectedServiceLabel = useMemo(() => {
    if (!serviceId) {
      return "";
    }

    return services.find((service) => service.value === serviceId)?.label || "";
  }, [serviceId, services]);

  const reportText =
    filterMode === "single"
      ? `Shift report for ${selectedDate}`
      : `Shift report for the month of ${getMonthName(
          selectedMonth,
        )} and year ${selectedYear}`;

  return (
    <>
      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>FILTER MODE</span>

            <div className={styles.segmentGroup}>
              <button
                type="button"
                className={`${styles.segmentBtn} ${
                  filterMode === "single" ? styles.segmentActive : ""
                }`}
                onClick={() => setFilterMode("single")}
              >
                Single Date
              </button>

              <button
                type="button"
                className={`${styles.segmentBtn} ${
                  filterMode === "month" ? styles.segmentActive : ""
                }`}
                onClick={() => setFilterMode("month")}
              >
                Month / Year
              </button>
            </div>
          </div>

          {filterMode === "single" ? (
            <div className={styles.filterGroup}>
              <span className={styles.filterLabel}>DATE</span>

              <input
                type="date"
                className={styles.dateInput}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              />
            </div>
          ) : (
            <div className={styles.filterGroup}>
              <span className={styles.filterLabel}>MONTH & YEAR</span>

              <div className={styles.monthYearGroup}>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                >
                  {MONTHS.map((month) => (
                    <option key={month.value} value={month.value}>
                      {month.label}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                >
                  {YEARS.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className={styles.filterGroup}>
            <span className={styles.filterLabel}>SERVICE TYPE</span>

            <select
              className={styles.serviceSelect}
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
            >
              <option value="">All Services</option>

              {services.map((service) => (
                <option key={service.value} value={service.value}>
                  {service.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className={styles.reportTitle}>
          {reportText}

          {selectedServiceLabel && (
            <span className={styles.selectedServiceLabel}>
              {" "}
              - {selectedServiceLabel}
            </span>
          )}
        </p>
      </div>
      <div className={styles.reportTableCardOuter}>
        <div className={styles.reportTableCard}>
          <table className={styles.reportTable}>
            <thead>
              <tr>
                <th>DATE</th>
                <th>INVOICE #</th>
                <th>PACKAGE(S)</th>
                <th className={styles.rightText}>TOTAL COST</th>
                <th className={styles.centerText}>EMP</th>
              </tr>
            </thead>

            <tbody>
              {loading || !hasFetched ? (
                <ShiftReportSkeletonRows />
              ) : rows.length > 0 ? (
                rows.map((row, index) => {
                  const packages = getPackages(row);

                  return (
                    <tr key={`${row.appt_id || getInvoiceNumber(row)}-${index}`}>
                      <td>{getDate(row)}</td>

                      <td>
                        <strong>{getInvoiceNumber(row)}</strong>
                      </td>

                      <td>
                        {packages.length > 0 ? (
                          <div className={styles.packageList}>
                            {packages.map((pkg: any, pkgIndex: number) => (
                              <div key={`${pkg.name}-${pkgIndex}`}>
                                {pkg.name}{" "}
                                <strong>({formatMoney(pkg.cost)})</strong>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className={styles.dash}>—</span>
                        )}
                      </td>

                      <td className={styles.rightText}>
                        <strong>{formatMoney(getTotalCost(row))}</strong>
                      </td>

                      <td className={styles.centerText}>
                        <span className={styles.empBadge}>
                          {getEmployeeCode(row)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className={styles.emptyCell}>
                    No shift report found.
                  </td>
                </tr>
              )}
            </tbody>

            {!loading && hasFetched && rows.length > 0 && (
              <tfoot>
                <tr className={styles.summaryRow}>
                  <td colSpan={2}>
                    <strong>{summary.transactions} TRANSACTIONS</strong>
                  </td>

                  <td />

                  <td className={styles.rightText}>
                    <div className={styles.summaryLines}>
                      <div>
                        <span>Subtotal (before GST)</span>
                        <strong>{formatMoney(summary.subtotal)}</strong>
                      </div>

                      <div>
                        <span>GST ({apiSummary.gstPercent})</span>
                        <strong>{formatMoney(summary.gst)}</strong>
                      </div>
                    </div>
                  </td>

                  <td />
                </tr>

                <tr className={styles.totalRevenueRow}>
                  <td colSpan={3}>TOTAL REVENUE</td>

                  <td className={styles.rightText}>
                    {formatMoney(summary.totalRevenue)}
                  </td>

                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </>
  );
}
