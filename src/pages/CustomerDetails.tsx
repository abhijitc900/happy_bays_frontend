import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Car, ChevronLeft, Eye, Pencil, Save } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiCallWithToken } from "../axios/apiCall";
import PageLoader from "../components/loader/PageLoader";
import styles from "../pages/appointment/appointment.module.css";
import quoteStyles from "../pages/invoices-content/invoicesQuotes.module.css";
import { toast } from "sonner";

type PackageItem = {
  appointment_id?: string;
  package_id?: number | null;
  pck_type?: string;
  pck_name?: string;
  pck_cost?: number | string;
};

type LastAppointment = {
  appt_id?: number;
  appt_customer_id?: number;
  appt_service_id?: number;
  appointment_date?: string;
  appointment_drop_time?: string;
  appointment_pickup_time?: string;
  appt_car_year?: string;
  appt_make_id?: number;
  appt_model_id?: number;
  mast_invoice_brand_id?: number;
  appointment_code?: string;
  comment?: string;
  appt_status?: number;
  appt_shop_status?: number;
  created_at?: string;
  make: any;
  make_model: any;
  updated_at?: string;
  base_packages?: PackageItem[];
  addon_packages?: PackageItem[];
  custom_packages?: PackageItem[];
  total_cost?: number | string;
  service?: {
    service_id?: number;
    service_name?: string;
    default_brand?: {
      id?: number;
      brand_name?: string;
    } | null;
  } | null;
};
type QuoteItem = {
  id?: number;
  quote_number?: string;
  quote_date?: string;
  created_at?: string;
  customer_id?: number | null;
  total?: number | string;
  vehicle_year?: number | null;
  service_name?: string;
  make?: { make_name?: string } | null;
  make_model?: { model_name?: string } | null;
};

type CustomerDetailsResponse = {
  customer_id?: number | string;
  customer_email?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_notes?: string | null;
  highlight_comment?: number | null;
  customer_note_updated_by?: number | null;
  customer_note_updated_at?: string | null;
  visits_count?: number | string;
  visits?: number | string;
  total_spent?: number | string;
  total_amount?: number | string;
  appointments?: LastAppointment[] | null;
  invoices?: any;
  quotes?: QuoteItem[] | null;
  note_updated_by?: {
    emp_id?: number;
    emp_fname?: string;
    emp_lname?: string;
  } | null;
};

const mapQuote = (q: QuoteItem) => ({
  id: q.id,
  code: q.quote_number,
  date: q.quote_date ?? q.created_at,
  vehicle:
    [q.vehicle_year, q.make?.make_name, q.make_model?.model_name]
      .filter(Boolean)
      .join(" ") || "—",
  service: q.service_name || "—",
  total: q.total,
});
const STATUS_MAP: Record<number, { label: string; cls: string }> = {
  1: { label: "PENDING", cls: "pending" },
  2: { label: "CONFIRMED", cls: "confirmed" },
  3: { label: "COMPLETED", cls: "completed" },
  4: { label: "CANCELLED", cls: "cancelled" },
};

const formatMoney = (amount?: number | string | null) => {
  const value = Number(amount || 0);

  if (Number.isNaN(value)) {
    return "$0.00";
  }

  return `$${value.toFixed(2)}`;
};

const formatDate = (date?: string | null) => {
  if (!date) return "—";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toISOString().slice(0, 10);
};

const formatTime = (time?: string) => {
  if (!time) return "—";

  const [hourValue, minuteValue] = time.split(":");
  const hour = Number(hourValue);

  if (Number.isNaN(hour)) {
    return time;
  }

  const ampm = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;

  return `${hour12}:${minuteValue} ${ampm}`;
};

const formatCustomerId = (id?: number | string) => {
  if (!id) return "—";

  const cleanId = String(id).replace(/^C-/, "");

  return `C-${cleanId}`;
};

const formatNoteUpdatedAt = (date?: string | null) => {
  if (!date) return "";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  const formattedDate = parsedDate.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const formattedTime = parsedDate
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace("AM", "a.m.")
    .replace("PM", "p.m.");

  return `${formattedDate}, ${formattedTime}`;
};

const getAllPackages = (appointment?: LastAppointment | null) => {
  return [
    ...(appointment?.base_packages || []),
    ...(appointment?.addon_packages || []),
    ...(appointment?.custom_packages || []),
  ];
};

const getPackagesTotal = (appointment?: LastAppointment | null) => {
  const packages = getAllPackages(appointment);

  return packages.reduce((total, item) => {
    const cost = Number(item.pck_cost || 0);

    return total + (Number.isNaN(cost) ? 0 : cost);
  }, 0);
};

const getPackageNames = (packages?: PackageItem[]) => {
  if (!packages || packages.length === 0) {
    return "—";
  }

  return packages
    .map((item) => {
      const cost = Number(item.pck_cost || 0);

      if (Number.isNaN(cost)) {
        return item.pck_name || "—";
      }

      return `${item.pck_name || "—"} — ${formatMoney(cost)}`;
    })
    .join(", ");
};

const getServiceName = (appointment?: LastAppointment | null) => {
  if (appointment?.service?.service_name) {
    return appointment.service.service_name;
  }

  if (!appointment?.appt_service_id) return "—";

  // fallback only if the API doesn't send the service object
  return `Service #${appointment.appt_service_id}`;
};
const getServiceClass = (name?: string) => {
  const n = (name || "").toLowerCase();
  if (n.includes("detail")) return quoteStyles.detailing;
  if (n.includes("ppf")) return quoteStyles.ppf;
  if (n.includes("tint")) return quoteStyles.tinting;
  return ""; // unknown service keeps the default pill look
};
const getVehicleName = (appointment?: LastAppointment | null) => {
  if (!appointment) return "—";

  const { appt_car_year, make, make_model } = appointment;

  return (
    [appt_car_year, make?.make_name, make_model?.model_name]
      .filter(
        (value) =>
          value !== null &&
          value !== undefined &&
          String(value).trim().toLowerCase() !== "null" &&
          String(value).trim() !== "",
      )
      .join(" ") || "—"
  );
};

const Field = ({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) => (
  <div className={styles.field}>
    <span className={styles.fieldLabel}>{label}</span>
    <span className={styles.fieldValue}>{value || "—"}</span>
  </div>
);

const Card = ({ children }: { children: ReactNode }) => (
  <div className={styles.card}>{children}</div>
);

const SectionTitle = ({ children }: { children: ReactNode }) => (
  <p className={styles.sectionTitle}>{children}</p>
);

const tableHeadStyle: CSSProperties = {
  color: "#94a3b8",
  fontSize: 11,
  fontWeight: 800,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  textAlign: "left",
  padding: "0 8px 12px",
  borderBottom: "1px solid #edf1f5",
};

const tableCellStyle: CSSProperties = {
  color: "#475569",
  fontSize: 13,
  fontWeight: 400,
  textAlign: "start",
  padding: "10px 8px",
  borderBottom: "1px solid #f1f5f9",
  verticalAlign: "middle",
};

const emptyCellStyle: CSSProperties = {
  ...tableCellStyle,
  textAlign: "center",
  color: "#94a3b8",
  padding: "30px 0",
};

export default function CustomerDetails() {
  const navigate = useNavigate();
  const location = useLocation();

  const customerIdFromState = location.state?.customer_id;
  const fallbackCustomer = location.state?.customer;

  const [loading, setLoading] = useState(false);

  const [customer, setCustomer] = useState<CustomerDetailsResponse | null>(
    fallbackCustomer || null,
  );

  const [isEditing, setIsEditing] = useState(false);

  const [editForm, setEditForm] = useState({
    customer_name: "",
    customer_phone: "",
    customer_email: "",
  });

  const [savingCustomer, setSavingCustomer] = useState(false);

  // Customer notes states
  const [customerNotes, setCustomerNotes] = useState("");
  const [highlight, setHighlight] = useState<0 | 1>(0);

  const [originalNotes, setOriginalNotes] = useState("");
  const [originalHighlight, setOriginalHighlight] = useState<0 | 1>(0);

  const [savingNotes, setSavingNotes] = useState(false);
  // const [quotes, setQuotes] = useState<QuoteItem[]>([]);
  const quotes = customer?.quotes ?? [];

  const lastAppointments = customer?.appointments || null;
  const allInvoices = customer?.invoices || null;

  const customerName =
    customer?.customer_name || location.state?.customer_name || "—";

  const customerCode = formatCustomerId(
    customer?.customer_id || customerIdFromState,
  );

  const customerPhone = customer?.customer_phone || "—";
  const customerEmail = customer?.customer_email || "—";

  // Check whether notes or highlight checkbox has changed
  const notesChanged = useMemo(() => {
    return customerNotes !== originalNotes || highlight !== originalHighlight;
  }, [customerNotes, originalNotes, highlight, originalHighlight]);

  // Last updated information
  const noteUpdatedBy = Number(customer?.customer_note_updated_by || 0);
  const noteUpdatedByName = [
    customer?.note_updated_by?.emp_fname,
    customer?.note_updated_by?.emp_lname,
  ]
    .filter(Boolean)
    .join(" ");
  const noteUpdatedAt = customer?.customer_note_updated_at;

  const showNoteUpdatedInfo = noteUpdatedBy > 0 && !!noteUpdatedAt;

  const handleNanigateToInvoice = (id: number) => {
    navigate(`/invoice/${id}`, {
      state: {
        mode: "edit",
      },
    });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setEditForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleCancelEdit = () => {
    setEditForm({
      customer_name: customer?.customer_name || "",
      customer_phone: customer?.customer_phone || "",
      customer_email: customer?.customer_email || "",
    });

    setIsEditing(false);
  };

  // Update customer information
  const handleSave = async () => {
    const customerId = customer?.customer_id || customerIdFromState;

    if (!customerId) {
      toast.error("Customer ID not found");
      return;
    }

    setSavingCustomer(true);

    try {
      const res = await apiCallWithToken({
        url: `/customer/${customerId}/update`,
        method: "POST",
        data: {
          customer_name: editForm.customer_name.trim(),
          customer_phone: editForm.customer_phone.trim(),
          customer_email: editForm.customer_email.trim(),
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update customer details");
        return;
      }

      setCustomer((prev) =>
        prev
          ? {
              ...prev,
              customer_name: editForm.customer_name.trim(),
              customer_phone: editForm.customer_phone.trim(),
              customer_email: editForm.customer_email.trim(),
            }
          : prev,
      );

      setIsEditing(false);

      toast.success(res.message || "Customer details updated successfully");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to update customer details",
      );
    } finally {
      setSavingCustomer(false);
    }
  };

  // Save customer notes
  const handleSaveNotes = async () => {
    const customerId = customer?.customer_id || customerIdFromState;

    if (!customerId) {
      toast.error("Customer ID not found");
      return;
    }

    if (!notesChanged) {
      return;
    }

    setSavingNotes(true);

    try {
      const res = await apiCallWithToken({
        url: `customer/${customerId}/update-notes`,
        method: "POST",
        data: {
          customer_notes: customerNotes,
          highlight_comment: highlight,
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update customer notes");
        return;
      }

      const responseData = res.data?.data || res.data || {};

      const savedNotes = responseData.customer_notes ?? customerNotes;

      const savedHighlight: 0 | 1 =
        Number(responseData.highlight_comment ?? highlight) === 1 ? 1 : 0;

      setCustomer((prev) =>
        prev
          ? {
              ...prev,
              customer_notes: savedNotes,
              highlight_comment: savedHighlight,
              customer_note_updated_by:
                responseData.customer_note_updated_by ??
                prev.customer_note_updated_by,
              customer_note_updated_at:
                responseData.customer_note_updated_at ??
                prev.customer_note_updated_at,
            }
          : prev,
      );

      setCustomerNotes(savedNotes);
      setOriginalNotes(savedNotes);

      setHighlight(savedHighlight);
      setOriginalHighlight(savedHighlight);

      toast.success(res.message || "Customer notes updated successfully");
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to update customer notes",
      );
    } finally {
      setSavingNotes(false);
    }
  };

  // Fetch customer details
  useEffect(() => {
    if (!customerIdFromState) {
      navigate("/customers");
      return;
    }

    const fetchCustomerDetails = async () => {
      setLoading(true);

      try {
        const res = await apiCallWithToken({
          url: `customer/${customerIdFromState}`,
        });

        if (!res.success) {
          setCustomer(fallbackCustomer || null);
          return;
        }

        const responseData = res.data?.data || res.data || null;

        setCustomer(responseData);
      } catch (error) {
        console.error("Error fetching customer details:", error);
        setCustomer(fallbackCustomer || null);
      } finally {
        setLoading(false);
      }
    };

    fetchCustomerDetails();
  }, [customerIdFromState, navigate, fallbackCustomer]);
  // TEMP: just to inspect the quotes-customer-search response
  useEffect(() => {
    const phone = customer?.customer_phone;
    if (!phone) return;

    const digits = phone.replace(/\D/g, ""); // "+1 403 370 5050" -> "14033705050"

    const searchQuotesByPhone = async () => {
      try {
        const res = await apiCallWithToken({
          url: `quotes`,
          method: "GET",
        });
        console.log("quotes-customer-search response:", res);
      } catch (error) {
        console.error("quotes-customer-search failed:", error);
      }
    };

    searchQuotesByPhone();
  }, [customer?.customer_phone]);
  // Initialize customer edit form
  useEffect(() => {
    if (customer) {
      setEditForm({
        customer_name: customer.customer_name || "",
        customer_phone: customer.customer_phone || "",
        customer_email: customer.customer_email || "",
      });
    }
  }, [customer]);

  // Initialize notes from API response
  useEffect(() => {
    if (customer) {
      const notes = customer.customer_notes || "";

      const highlighted: 0 | 1 =
        Number(customer.highlight_comment) === 1 ? 1 : 0;

      setCustomerNotes(notes);
      setOriginalNotes(notes);

      setHighlight(highlighted);
      setOriginalHighlight(highlighted);
    }
  }, [
    customer?.customer_id,
    customer?.customer_notes,
    customer?.highlight_comment,
  ]);

  return (
    <div className={styles.page}>
      <PageLoader loading={loading} />

      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <button className={styles.iconBtn} onClick={() => navigate(-1)}>
            <ChevronLeft size={18} />
          </button>

          <div>
            <h2 className={styles.title}>{customerName}</h2>
            <p className={styles.code}>{customerCode}</p>
          </div>
        </div>

        <div className={`${styles.headerRight} ${styles.headerRightCustomer}`}>
          <div className={styles.headerRightlt}>
            <h3>{customer?.visits_count ?? 0}</h3>
            <p>VISITS</p>
          </div>

          <div className={styles.headerRightSpent}>
            <h3>{formatMoney(customer?.total_spent)}</h3>
            <p>TOTAL SPENT</p>
          </div>
        </div>
      </div>

      {!loading && (
        <div className={styles.body}>
          <div className={styles.twoCol}>
            <Card>
              <div className={styles.cardHeader}>
                <SectionTitle>CUSTOMER INFO</SectionTitle>

                {!isEditing && (
                  <button
                    type="button"
                    className={styles.pencilIcon}
                    data-tooltip="Edit customer information"
                    aria-label="Edit customer information"
                    onClick={() => setIsEditing(true)}
                  >
                    <Pencil size={16} />
                  </button>
                )}
              </div>

              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSave();
                  }}
                >
                  <div className={styles.formGroup}>
                    <label className={styles.fieldLabel}>CUSTOMER ID</label>

                    <input
                      className={`${styles.input} ${styles.inputReadonly}`}
                      value={customerCode}
                      disabled
                      readOnly
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.fieldLabel}>NAME</label>

                    <input
                      className={styles.input}
                      name="customer_name"
                      value={editForm.customer_name}
                      onChange={handleInputChange}
                      required
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.fieldLabel}>PHONE</label>

                    <input
                      className={styles.input}
                      name="customer_phone"
                      value={editForm.customer_phone}
                      onChange={handleInputChange}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.fieldLabel}>EMAIL</label>

                    <input
                      className={styles.input}
                      type="email"
                      name="customer_email"
                      value={editForm.customer_email}
                      onChange={handleInputChange}
                    />
                  </div>

                  <div className={styles.formActions}>
                    <button
                      type="button"
                      className={styles.cancelBtn}
                      onClick={handleCancelEdit}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className={styles.saveBtn}
                      disabled={savingCustomer}
                    >
                      <Save size={12} />
                      {savingCustomer ? "Saving..." : "Save"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <Field label="CUSTOMER ID" value={customerCode} />
                  <Field label="NAME" value={customerName} />
                  <Field label="PHONE" value={customerPhone} />
                  <Field label="EMAIL" value={customerEmail} />
                </>
              )}
            </Card>

            <Card>
              <SectionTitle>VEHICLES ON FILE</SectionTitle>

              {lastAppointments?.length ? (
                lastAppointments.map((appt, index) => (
                  <p className={styles.shopStatus} key={appt.appt_id ?? index}>
                    <span className={styles.carIcon}>
                      <Car />
                    </span>

                    <span>{getVehicleName(appt)}</span>
                  </p>
                ))
              ) : (
                <p className={styles.shopStatus}>No vehicles found.</p>
              )}
            </Card>
          </div>

          {/* CUSTOMER NOTES */}
          <Card>
            <div>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <SectionTitle>Customer Notes</SectionTitle>

                  <p className={styles.notesSub}>
                    Internal notes automatically carry forward to future
                    appointments.
                  </p>
                </div>

                {showNoteUpdatedInfo && (
                  <span className={styles.notesUpdated}>
                    Last updated by {noteUpdatedByName} ·{" "}
                    {formatNoteUpdatedAt(noteUpdatedAt)}
                  </span>
                )}
              </div>

              <textarea
                className={`${styles.input} ${styles.customerNotesInput}`}
                placeholder="Add customer preferences or recurring reminders…"
                rows={5}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
              />

              <div className={styles.notesFooter}>
                <label className={styles.highlightcalendarcheck}>
                  <input
                    type="checkbox"
                    checked={highlight === 1}
                    onChange={(e) => setHighlight(e.target.checked ? 1 : 0)}
                  />

                  <span>Highlight on Calendar</span>
                </label>

                <button
                  type="button"
                  className={styles.saveNotesBtn}
                  onClick={handleSaveNotes}
                  disabled={!notesChanged || savingNotes}
                >
                  <Save size={14} />
                  {savingNotes ? "Saving..." : "Save Notes"}
                </button>
              </div>
            </div>
          </Card>

          {/* SERVICE HISTORY */}
          <div className={styles.borderTable}>
            <Card>
              <SectionTitle>SERVICE HISTORY</SectionTitle>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={tableHeadStyle}>DATE</th>
                      <th style={tableHeadStyle}>SERVICE</th>
                      <th style={tableHeadStyle}>VEHICLE</th>
                      <th style={tableHeadStyle}>STATUS</th>
                      <th style={tableHeadStyle}>TOTAL</th>
                    </tr>
                  </thead>

                  <tbody>
                    {lastAppointments?.length ? (
                      lastAppointments.map((appt, index) => {
                        const appointmentStatus =
                          STATUS_MAP[appt?.appt_status || 1] || STATUS_MAP[1];

                        return (
                          <tr key={appt.appt_id ?? index}>
                            <td style={tableCellStyle}>
                              {formatDate(appt.appointment_date)}
                            </td>

                            <td style={tableCellStyle}>
                              <span
                                className={`${styles.servicePill} align-self-start ${quoteStyles.serviceTag} ${getServiceClass(getServiceName(appt))}`}
                              >
                                {getServiceName(appt)}
                              </span>
                            </td>

                            <td style={tableCellStyle}>
                              {getVehicleName(appt)}
                            </td>

                            <td style={tableCellStyle}>
                              <span
                                className={`${styles.statusBadge} ${
                                  styles[appointmentStatus.cls]
                                }`}
                              >
                                {appointmentStatus.label}
                              </span>
                            </td>

                            <td style={tableCellStyle}>
                              <strong>{formatMoney(appt?.total_cost)}</strong>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td style={emptyCellStyle} colSpan={5}>
                          No service history found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {/* INVOICES */}
          <div className={styles.borderTable}>
            <Card>
              <SectionTitle>INVOICES</SectionTitle>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={tableHeadStyle}>DATE</th>
                      <th style={tableHeadStyle}>INVOICE #</th>
                      <th style={tableHeadStyle}>BRAND</th>
                      <th style={tableHeadStyle}>SERVICE</th>
                      <th style={tableHeadStyle}>TOTAL</th>
                      <th style={tableHeadStyle}>&nbsp;</th>
                    </tr>
                  </thead>

                  <tbody>
                    {allInvoices?.length ? (
                      allInvoices.map((inv: any, index: number) => {
                        const {
                          appt_id,
                          invoice_date,
                          invoice_code,
                          service,
                          gross_total,
                        } = inv || {};

                        return (
                          <tr key={appt_id ?? index}>
                            <td style={tableCellStyle}>
                              {formatDate(invoice_date)}
                            </td>

                            <td style={tableCellStyle}>
                              <strong>#{invoice_code}</strong>
                            </td>

                            <td style={tableCellStyle}>
                              {service?.default_brand?.brand_name || "—"}
                            </td>

                            <td style={tableCellStyle}>
                              {service?.service_name || "—"}
                            </td>

                            <td style={tableCellStyle}>
                              <strong>{formatMoney(gross_total)}</strong>
                            </td>

                            <td
                              // className={styles.viewBtn1}
                              style={tableCellStyle}
                            >
                              <Eye
                                style={{
                                  cursor: "pointer",
                                  display: "inline-block",
                                  verticalAlign: "middle",
                                }}
                                onMouseEnter={(e) =>
                                  (e.currentTarget.style.color = "#155dfc")
                                }
                                onMouseLeave={(e) =>
                                  (e.currentTarget.style.color = "")
                                }
                                size={14}
                                onClick={() => handleNanigateToInvoice(appt_id)}
                              />
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td style={emptyCellStyle} colSpan={6}>
                          No invoices found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {/* QUOTES */}
          <div className={styles.borderTable}>
            <Card>
              <SectionTitle>Quotes</SectionTitle>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={tableHeadStyle}>Created</th>
                      <th style={tableHeadStyle}>Quote #</th>
                      <th style={tableHeadStyle}>Vehicle</th>
                      <th style={tableHeadStyle}>Service</th>
                      <th style={tableHeadStyle}>Total</th>
                    </tr>
                  </thead>

                  <tbody>
                    {quotes.length ? (
                      quotes.map((raw, index) => {
                        const q = mapQuote(raw);

                        return (
                          <tr key={q.id ?? index}>
                            <td style={tableCellStyle}>{formatDate(q.date)}</td>

                            <td style={tableCellStyle}>
                              <strong>{q.code ?? "—"}</strong>
                            </td>

                            <td style={tableCellStyle}>{q.vehicle}</td>

                            <td style={tableCellStyle}>
                              <span className={styles.servicePill}>
                                {q.service}
                              </span>
                            </td>

                            <td style={tableCellStyle}>
                              <strong>{formatMoney(q.total)}</strong>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td style={emptyCellStyle} colSpan={5}>
                          No Quotes found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
