import { useEffect, useState } from "react";
import {
  ChevronLeft,
  X,
  Pencil,
  FileText,
  Trash2,
  CircleCheckBig,
  AlertTriangle,
  Copy,
  ClipboardList,
  ExternalLink,
  QrCode,
  NotebookPen,
  Save,
} from "lucide-react";
import styles from "./appointment.module.css";
import { useLocation, useNavigate } from "react-router-dom";
import { apiCallWithToken } from "../../axios/apiCall";
import PageLoader from "../../components/loader/PageLoader";
import GenerateInvoiceModal from "../../components/modal/GenerateInvoiceModal";
import { toast } from "sonner";
import { getFirstErrorMessage } from "../../utils/helper";
import { useRole } from "../../hooks/useRole";

// ─── Types ────────────────────────────────────────────────────────────────────
type Appointment = {
  appt_id: number;
  appointment_code: string;
  appt_status: number;
  appt_shop_status: number;
  appointment_packages_sum_pck_cost: number;
  invoice_exists: boolean;
  comment?: string;
  next_invoice_code?: number;
  appointment_date: string;
  appointment_drop_time: string;
  appointment_pickup_time: string;
  appt_car_year: string;
  service?: { service_id: number; service_name: string };
  make?: { make_name: string };
  make_model?: { model_name: string };
  price_tier?: { tier_name: string };
  work_order: any;
  customer?: {
    customer_id: number;
    customer_name: string;
    customer_email?: string;
    customer_phone?: string;
  };
  base_packages?: { pck_name: string; pck_cost: number }[];
  addon_packages?: { pck_name: string; pck_cost: number }[];
  custom_packages?: { pck_name: string; pck_cost: number }[];
  upgrade_packages?: {
    pricing_tier_name: string;
    pricing_tier_price: number;
  }[];
  booked_by?: { emp_fname: string; emp_lname: string };
  work_order_notes?: string | null;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const STATUS_MAP: Record<number, { label: string; cls: string }> = {
  1: { label: "PENDING", cls: "pending" },
  2: { label: "COMPLETED", cls: "completed" },
  3: { label: "COMPLETED", cls: "completed" },
  4: { label: "CANCELLED", cls: "cancelled" },
};

const SHOP_STATUS_MAP: Record<number, string> = {
  1: "Not started",
  2: "In progress",
  3: "For Inspection",
  4: "Completed — work verified by office.",
};

const SERVICE_CLASS_MAP: Record<number, string> = {
  1: "detailingService",
  2: "ppfService",
  3: "tintingService",
};
const SERVICE_DOT_MAP: Record<number, string> = {
  1: "detailingDot",
  2: "ppfDot",
  3: "tintingDot",
};

// const formatTime = (time?: string) => {
//   if (!time) return "—";
//   const [h, m] = time.split(":");
//   const hour = Number(h);
//   const ampm = hour >= 12 ? "PM" : "AM";
//   const h12 = hour % 12 || 12;
//   return `${h12}:${m} ${ampm}`;
// };
const formatTime = (time?: string) => {
  if (!time || time === "00:00:00" || time === "00:00") return "—";

  const [h, m] = time.split(":");
  const hour = Number(h);
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;

  return `${h12}:${m} ${ampm}`;
};
const formatDate = (date?: string) => {
  if (!date) return "—";
  const d = new Date(date);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
};

const customerId = (id?: number) => (id ? `C-${String(id).slice(-5)}` : "—");

// ─── Sub-components ───────────────────────────────────────────────────────────
const Field = ({ label, value }: { label: string; value?: string | null }) => (
  <div className={styles.field}>
    <span className={styles.fieldLabel}>{label}</span>
    <span className={styles.fieldValue}>{value || "—"}</span>
  </div>
);

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className={styles.card}>{children}</div>
);

const NoteCard = ({ children }: { children: React.ReactNode }) => (
  <div className={styles.notesCard}>{children}</div>
);

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <p className={styles.sectionTitle}>{children}</p>
);

// ─── Component ────────────────────────────────────────────────────────────────
const AppointmentOverView = () => {
  const { isAdmin, isContractor } = useRole();
  const location = useLocation();
  const navigate = useNavigate();
  const { appointmentId, appointmentCode } = location?.state || {};

  const [appt, setAppt] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(false);

  const [editingStatus, setEditingStatus] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<number | null>(null);
  const serviceClass =
    SERVICE_CLASS_MAP[appt?.service?.service_id ?? 0] ?? "defaultService";
  const dotClass = SERVICE_DOT_MAP[appt?.service?.service_id ?? 0];

  const [invoicePopuopModalOpen, setInvoicePopuopModalOpen] = useState(false);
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
  const [creatingWorkOrder, setCreatingWorkOrder] = useState(false);
  const [initials, setInitials] = useState("");
  const [workOrderModalOpen, setWorkOrderModalOpen] = useState(false);
  const [workOrderData, setWorkOrderData] = useState<{
    link: string;
    qr_code: string;
    customer_name: string;
    work_order_id: number | string;
  } | null>(null);
  const [editingNotes, setEditingNotes] = useState(false);

  const handleUndo = () => {
    setSelectedStatus(appt?.appt_shop_status ?? null);
    setEditingStatus(true);
  };
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const startEditNotes = () => {
    setNotesDraft(appt?.work_order_notes ?? "");
    setEditingNotes(true);
  };

  const cancelEditNotes = () => {
    setEditingNotes(false);
    setNotesDraft("");
  };

  const saveNotes = async () => {
    setSavingNotes(true);
    try {
      const res = await apiCallWithToken({
        url: "/appointments/update-work-order-notes", // 👈 change to your real endpoint
        method: "POST",
        data: {
          appt_id: appt?.appt_id,
          work_order_notes: notesDraft.trim(),
        },
      });
      if (!res.success) return;
      toast.success(res.message || "Work order notes saved");
      setAppt((prev) =>
        prev ? { ...prev, work_order_notes: notesDraft.trim() } : prev,
      );
      setEditingNotes(false);
    } catch (error: any) {
      toast.error(getFirstErrorMessage(error));
    } finally {
      setSavingNotes(false);
    }
  };
  const fetch = async () => {
    setLoading(true);
    try {
      const res = await apiCallWithToken({
        url: `appointments/${appointmentId}`,
      });
      if (res.success) {
        setAppt(res.data);
        setEditingStatus(res.data?.appt_shop_status !== 4);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!appointmentId) return;
    fetch();
  }, [appointmentId]);

  const changeStatus = async (id: number) => {
    try {
      const payload = {
        appt_id: appt?.appt_id,
        appt_shop_status: id,
      };
      const res = await apiCallWithToken({
        url: "/appointments/change-shop-status",
        method: "POST",
        data: payload,
      });
      if (!res.success) return;
      toast.success(res?.message);
      fetch();
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);
      toast.error(msg);
    }
  };

  const handleEdit = () =>
    navigate("/edit-appointment", { state: { appointmentId, mode: "edit" } });

  const navigateToInvoice = (id: number) => {
    navigate(`/invoice/${id}`);
  };

  const handleDelete = async () => {
    if (!confirm("Delete this appointment?")) return;
    await apiCallWithToken({
      url: `appointments/${appointmentId}`,
      method: "DELETE",
    });
    navigate(-1);
  };

  const handleClickInvoice = () => {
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
    } = appt || {};

    if (invoice_exists && appt_id) {
      navigateToInvoice(appt_id);
    } else {
      const details = {
        appointmentId: appt_id,
        customerName: customer?.customer_name,
        appointmentCode: appointment_code,
        carDetails:
          [make?.make_name, make_model?.model_name].filter(Boolean).join(" ") ||
          "—",
        serviceType: service?.service_name,
        packages: [
          ...(base_packages ?? []),
          ...(addon_packages ?? []),
          ...(custom_packages ?? []),
        ],
        upgrade_packages: upgrade_packages || [],
        totalCost,
        next_invoice_code: next_invoice_code,
      };
      setAppointmentInfo(details);
      setInvoicePopuopModalOpen(true);
    }
  };

  const handleGenerateInvoice = async (values: any) => {
    try {
      setModalApiLoading(true);
      const res = await apiCallWithToken({
        url: "/appointments/generate-invoice",
        method: "POST",
        data: values,
      });

      if (!res.success) return;
      setInvoicePopuopModalOpen(false);
      toast.success(res.message || "Invoice generated successfully");
      const { appt_id } = appt || {};
      appt_id && navigateToInvoice(appt_id);
    } catch (error: any) {
    } finally {
      setModalApiLoading(false);
    }
  };

  const createWorkOrder = async () => {
    setCreatingWorkOrder(true);
    try {
      // setWorkOrderModalOpen(true);
      const res = await apiCallWithToken({
        url: "/appointments/create-workorder",
        method: "POST",
        data: {
          appt_id: appt?.appt_id,
        },
      });

      if (!res.success) return;

      setWorkOrderData({
        link: res.data?.link,
        qr_code: res.data?.qr_code,
        customer_name: res.data?.customer_name,
        work_order_id: res.data?.work_order_id,
      });
      fetch();
      toast.success(res.message);
      setWorkOrderModalOpen(true);
    } catch (error: any) {
      const msg = getFirstErrorMessage(error);
      toast.error(msg);
    } finally {
      setCreatingWorkOrder(false);
    }
  };
  const handleCopyLink = async () => {
    if (!workOrderData?.link) return;
    try {
      await navigator.clipboard.writeText(workOrderData.link);
      toast.success("Link copied");
    } catch {
      toast.error("Copy failed, please copy manually");
    }
  };
  const closeWorkOrderModal = () => {
    setWorkOrderModalOpen(false);
    setWorkOrderData(null);
  };

  const handleOpenForm = () => {
    if (!workOrderData?.link) return;
    window.open(workOrderData.link, "_blank", "noopener,noreferrer");
  };

  useEffect(() => {
    if (appt?.appt_shop_status !== undefined) {
      setSelectedStatus(appt.appt_shop_status);
    }
  }, [appt?.appt_shop_status]);

  const status = STATUS_MAP[appt?.appt_status ?? 1];
  const shopStatus = SHOP_STATUS_MAP[appt?.appt_shop_status ?? 0];

  if (isContractor) {
    if (!appt) return;

    const {
      base_packages = [],
      addon_packages = [],
      custom_packages = [],
    } = appt || {};
    const packages = [...base_packages, ...addon_packages, ...custom_packages];

    return (
      <div className={styles.page}>
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <button
              className={styles.iconBtn}
              onClick={() =>
                navigate(`/appointment-details?date=${appt?.appointment_date}`)
              }
            >
              <ChevronLeft size={18} />
            </button>
            <div>
              <h2 className={styles.title}>Appointment Details</h2>
              <p className={styles.code}>VIEW ONLY</p>
            </div>
          </div>

          <span className={`${styles.statusBadge} ${styles[status?.cls]}`}>
            {status?.label}
          </span>
        </div>

        <div className={styles.body}>
          <Card>
            <div className={styles.customerCard}>
              <div className={styles.avatar}>
                {appt?.customer?.customer_name?.charAt(0).toUpperCase()}
              </div>

              <div className={styles.customerInfo}>
                <span className={styles.label}>CUSTOMER</span>
                <h4>{appt?.customer?.customer_name}</h4>
              </div>
            </div>
          </Card>

          <Card>
            <SectionTitle>VEHICLE</SectionTitle>
            <Field
              label="YEAR / MAKE / Model"
              value={`${appt?.appt_car_year} ${appt?.make?.make_name} ${appt?.make_model?.model_name}`}
            />{" "}
            {/* <Field label="MAKE" value={appt?.make?.make_name} />
            <Field label="MODEL" value={appt?.make_model?.model_name} /> */}
            <Field label="PRICING TIER" value={appt?.price_tier?.tier_name} />
          </Card>

          <Card>
            <SectionTitle>Service & Schedule</SectionTitle>
            <span className={`${styles.servicePill} ${styles[serviceClass]}`}>
              {appt.service?.service_name}
            </span>
            <Field label="DATE" value={formatDate(appt.appointment_date)} />
            <Field
              label="DROP-OFF TIME"
              value={formatTime(appt.appointment_drop_time)}
            />
            <Field
              label="PICK-UP TIME"
              value={formatTime(appt.appointment_pickup_time)}
            />
            {/* <Field
              label="BOOKED BY"
              value={
                appt.booked_by
                  ? `${appt.booked_by.emp_fname} ${appt.booked_by.emp_lname}`
                  : undefined
              }
            />
            <Field label="COMMENT" value={appt.comment} /> */}
          </Card>

          <Card>
            <SectionTitle>Work Order</SectionTitle>
            {packages?.length ? (
              packages.map((pck: any) => (
                <div
                  key={pck.id ?? pck.pck_name}
                  style={{ display: "flex", gap: 4, alignItems: "center" }}
                >
                  <span className={styles.dot}></span>
                  <span className={styles.fieldValue}>{pck.pck_name}</span>
                </div>
              ))
            ) : (
              <span className={styles.fieldValue}>No packages</span>
            )}
          </Card>

          {appt?.comment && (
            <NoteCard>
              <SectionTitle>Notes</SectionTitle>

              <p className={styles.notesText}>{appt.comment}</p>
            </NoteCard>
          )}

          <Card>
            <div className={styles.statusEditor}>
              <div className={styles.statusButtons}>
                <button
                  className={`${styles.statusBtn} ${selectedStatus === 1 ? styles.active : ""}`}
                  onClick={() => {
                    changeStatus(1);
                    setSelectedStatus(1);
                  }}
                >
                  Waiting
                </button>

                <button
                  className={`${styles.statusBtn} ${selectedStatus === 2 ? styles.active : ""}`}
                  onClick={() => {
                    changeStatus(2);
                    setSelectedStatus(2);
                  }}
                >
                  Working
                </button>

                <button
                  className={`${styles.statusBtn} ${selectedStatus === 3 ? styles.active : ""}`}
                  onClick={() => {
                    changeStatus(3);
                    setSelectedStatus(3);
                  }}
                >
                  ✓ Ready For Inspection
                </button>
              </div>
              {selectedStatus === 3 && (
                <div className={styles.initialsSection}>
                  <label
                    className={styles.initialsLabel}
                    htmlFor="contractor-initials"
                  >
                    Your Initials
                  </label>

                  <input
                    id="contractor-initials"
                    type="text"
                    className={`${styles.initialsInput} form-control`}
                    placeholder="E.g. JD"
                    value={initials}
                    maxLength={4}
                    autoComplete="off"
                    onChange={(event) =>
                      setInitials(event.target.value.toUpperCase())
                    }
                  />
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {/* ── Header — stays fixed at top ─────────────────────────────── */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <button
            className={styles.iconBtn}
            onClick={() =>
              navigate(`/appointment-details?date=${appt?.appointment_date}`)
            }
          >
            <ChevronLeft size={18} />
          </button>
          <div>
            <h2 className={styles.title}>Appointment Details</h2>
            <p className={styles.code}>
              {(appt?.appointment_code || appointmentCode || appointmentId) &&
                `#${appt?.appointment_code || appointmentCode || appointmentId}`}
            </p>
          </div>
        </div>

        {!isContractor && (
          <div className={styles.headerRight}>
            <button className={styles.editBtn} onClick={handleEdit}>
              <Pencil size={15} /> Edit
            </button>
            <button className={styles.invoiceBtn} onClick={handleClickInvoice}>
              <FileText size={15} /> Invoice
            </button>
            {isAdmin && (
              <button className={styles.deleteBtn} onClick={handleDelete}>
                <Trash2 size={15} /> Delete
              </button>
            )}
            <button
              className={styles.iconBtn}
              onClick={() =>
                navigate(`/appointment-details?date=${appt?.appointment_date}`)
              }
            >
              <X size={18} />
            </button>
          </div>
        )}
        {isContractor && (
          <span className={`${styles.statusBadge} ${styles[status?.cls]}`}>
            {status?.label}
          </span>
        )}
      </div>

      {/* ── Body ─────────────────────────────────────────────────────── */}
      <PageLoader loading={loading} />

      {!loading && appt && (
        <div className={styles.body}>
          {/* Status bar */}
          {!isContractor && (
            <div className={`${styles.statusBar} ${styles[status?.cls]}`}>
              <span className={`${styles.statusBadge} ${styles[status?.cls]}`}>
                {status?.label}
              </span>
              <span className={styles.servicePill1}>
                <span
                  className={`${styles.serviceDot} ${dotClass ? styles[dotClass] : ""}`}
                />
                {appt.service?.service_name}
              </span>
              {appt?.work_order?.status === 1 ? (
                <span className={styles.workOrderBadge}>
                  ✓ Work Order Signed
                </span>
              ) : (
                <button
                  className={styles.createWorkOrderBtn}
                  onClick={createWorkOrder}
                  disabled={creatingWorkOrder}
                >
                  <AlertTriangle size={14} strokeWidth={2} />
                  <span>Create Work Order</span>
                </button>
              )}
              <span className={styles.totalPrice}>
                ${appt.appointment_packages_sum_pck_cost?.toFixed(2)}
              </span>
            </div>
          )}

          {isContractor && (
            <Card>
              <div className={styles.customerCard}>
                <div className={styles.avatar}>
                  {appt.customer?.customer_name?.charAt(0).toUpperCase()}
                </div>

                <div className={styles.customerInfo}>
                  <span className={styles.label}>CUSTOMER</span>
                  <h4>{appt.customer?.customer_name}</h4>
                </div>
              </div>
            </Card>
          )}

          {/* Shop status */}
          {!isContractor && (
            <Card>
              <SectionTitle>SHOP STATUS</SectionTitle>

              {!editingStatus ? (
                <p className={styles.shopStatus}>
                  <span className={styles.shopStatusIcon}>
                    <CircleCheckBig size={16} />
                  </span>
                  <span>{shopStatus}</span>
                  {/* {appt.appt_shop_status === 1 && ( */}
                  <button className={styles.undoBtn} onClick={handleUndo}>
                    Undo
                  </button>
                  {/* )} */}
                </p>
              ) : (
                <div className={`${styles.statusEditor} d-flex flex-md-row`}>
                  <div className={styles.statusButtons}>
                    <button
                      className={`${styles.statusBtn} ${selectedStatus === 1 ? styles.active : ""}`}
                      onClick={() => {
                        changeStatus(1);
                        setSelectedStatus(1);
                      }}
                    >
                      Waiting
                    </button>

                    <button
                      className={`${styles.statusBtn} ${selectedStatus === 2 ? styles.active : ""}`}
                      onClick={() => {
                        changeStatus(2);
                        setSelectedStatus(2);
                      }}
                    >
                      Working
                    </button>

                    <button
                      className={`${styles.statusBtn} ${selectedStatus === 3 ? styles.active : ""}`}
                      onClick={() => {
                        changeStatus(3);
                        setSelectedStatus(3);
                      }}
                    >
                      ✓ Ready For Inspection
                    </button>
                  </div>

                  <button
                    className={styles.completeBtn}
                    onClick={() => {
                      changeStatus(4);
                      setEditingStatus(false);
                    }}
                  >
                    ⟳ Mark Completed
                  </button>
                </div>
              )}
            </Card>
          )}

          {/* Customer + Vehicle */}
          <div className={styles.twoCol}>
            <Card>
              <SectionTitle>CUSTOMER</SectionTitle>
              <Field label="NAME" value={appt.customer?.customer_name} />
              <Field label="EMAIL" value={appt.customer?.customer_email} />
              <Field label="PHONE" value={appt.customer?.customer_phone} />
              <Field
                label="CUSTOMER ID"
                value={customerId(appt.customer?.customer_id)}
              />
            </Card>

            <Card>
              <SectionTitle>VEHICLE</SectionTitle>
              <Field label="YEAR" value={appt.appt_car_year} />
              <Field label="MAKE" value={appt.make?.make_name} />
              <Field label="MODEL" value={appt.make_model?.model_name} />
              <Field label="PRICING TIER" value={appt.price_tier?.tier_name} />
            </Card>
          </div>

          {/* Packages + Appointment details */}
          <div className={styles.twoCol}>
            <Card>
              <SectionTitle>PACKAGES</SectionTitle>
              <Field
                label="BASE PACKAGE"
                value={appt.base_packages?.map((p) => p.pck_name).join(", ")}
              />
              <Field
                label="ADD-ON PACKAGE"
                value={appt.addon_packages?.map((p) => p.pck_name).join(", ")}
              />
              <Field
                label="CUSTOM PACKAGE"
                value={appt.custom_packages
                  ?.map((p) => `${p.pck_name} — $${p.pck_cost}`)
                  .join(", ")}
              />
            </Card>

            <Card>
              <SectionTitle>APPOINTMENT</SectionTitle>
              <Field label="DATE" value={formatDate(appt.appointment_date)} />
              <Field
                label="DROP-OFF TIME"
                value={formatTime(appt.appointment_drop_time)}
              />
              <Field
                label="PICK-UP TIME"
                value={formatTime(appt.appointment_pickup_time)}
              />
              {appt.comment?.trim() && (
                <Field label="APPOINTMENT NOTES" value={appt.comment} />
              )}
              {/* <Field
                label="BOOKED BY"
                value={
                  appt.booked_by
                    ? `${appt.booked_by.emp_fname} ${appt.booked_by.emp_lname}`
                    : undefined
                }
              />
              <Field label="COMMENT" value={appt.comment} /> */}
            </Card>
            <Card>
              <div className={styles.notesHeader}>
                <div className={styles.notesHeaderLeft}>
                  <NotebookPen size={15} />
                  <SectionTitle>WORK ORDER NOTES</SectionTitle>
                </div>

                <button
                  type="button"
                  className={styles.notesEditBtn}
                  onClick={startEditNotes}
                  aria-label="Edit work order notes"
                >
                  <Pencil size={14} />
                </button>
              </div>

              {editingNotes ? (
                <div className={styles.notesEditor}>
                  <textarea
                    className={styles.notesTextarea}
                    placeholder="Add notes from the customer's work order. Separate multiple notes with a blank line."
                    rows={4}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    autoFocus
                  />
                  <div className={styles.notesActions}>
                    <button
                      type="button"
                      className={styles.notesCancelBtn}
                      onClick={cancelEditNotes}
                      disabled={savingNotes}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={styles.notesSaveBtn}
                      onClick={saveNotes}
                      disabled={savingNotes}
                    >
                      <Save size={13} />
                      {savingNotes ? "Saving..." : "Save"}
                    </button>
                  </div>
                </div>
              ) : appt.work_order_notes ? (
                <p className={styles.notesBody}>{appt.work_order_notes}</p>
              ) : (
                <div className={styles.notesEmpty}>No work order notes</div>
              )}
            </Card>
          </div>

          {/* Work order */}
          <Card>
            <SectionTitle>WORK ORDER</SectionTitle>
            <div className={styles.workOrderBtns}>
              <button
                className={
                  appt?.work_order?.status === 1 && appt?.work_order?.link
                    ? styles.workOrderBtn
                    : styles.notCompletedBtn
                }
                onClick={() => {
                  if (
                    appt?.work_order?.status !== 1 ||
                    !appt?.work_order?.link
                  ) {
                    toast.error("Work order is not signed yet");
                    return;
                  }

                  window.open(
                    appt.work_order.link,
                    "_blank",
                    "noopener,noreferrer",
                  );
                }}
              >
                View Work Order
              </button>
              <button className={styles.notCompletedBtn}>
                Email Signed Copy
              </button>
            </div>
          </Card>
          {appt.booked_by && (
            <p className={styles.bookedBy}>
              Booked by{" "}
              <span>
                {`${appt.booked_by.emp_fname ?? ""} ${appt.booked_by.emp_lname ?? ""}`.trim()}
              </span>
            </p>
          )}
        </div>
      )}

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
      {workOrderModalOpen && (
        <div className={styles.woOverlay} onClick={closeWorkOrderModal}>
          <div className={styles.woModal} onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className={styles.woHeader}>
              <div className={styles.woHeaderLeft}>
                <div className={styles.woIconBox}>
                  <ClipboardList size={18} />
                </div>
                <div>
                  <h3 className={styles.woTitle}>Create Work Order</h3>
                  <p className={styles.woSubtitle}>
                    Scan the QR code with the office iPad, or copy the secure
                    link to open the work order.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.woCloseX}
                onClick={closeWorkOrderModal}
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className={styles.woBody}>
              {/* Left: QR */}
              <div className={styles.woPanel}>
                <div className={styles.woPanelLabel}>
                  <QrCode size={14} />
                  <span>SCAN QR CODE</span>
                </div>

                <div className={styles.woQrCard}>
                  {workOrderData?.qr_code && (
                    <img
                      src={workOrderData.qr_code}
                      alt="Work order QR code"
                      className={styles.woQrImg}
                    />
                  )}
                </div>

                <p className={styles.woQrCaption}>
                  Open the camera on the office iPad and point it at the code.
                </p>
              </div>

              {/* Right: Link */}
              <div className={`${styles.woPanel} ${styles.woPanelRight}`}>
                <div>
                  <div className={styles.woPanelLabel}>
                    <span>WORK ORDER LINK</span>
                  </div>
                  <p className={styles.woLinkDesc}>
                    Use this option if the QR code cannot be scanned. The
                    complete pre-filled URL is copied.
                  </p>

                  <div className={styles.woLinkBox}>
                    <div
                      className={styles.woLinkText}
                      title={workOrderData?.link}
                    >
                      {workOrderData?.link?.replace(/^https?:\/\//, "")}
                    </div>
                    <button
                      type="button"
                      className={styles.woCopyBtn}
                      onClick={handleCopyLink}
                    >
                      <Copy size={15} />
                      <span>Copy Link</span>
                    </button>
                  </div>
                </div>

                {/* <div className={styles.woInfoBox}>
                  The form is pre-filled for{" "}
                  <strong>{workOrderData?.customer_name}</strong> and work order{" "}
                  <strong>#{workOrderData?.work_order_id}</strong>.
                </div> */}
              </div>
            </div>

            {/* Footer */}
            <div className={styles.woFooter}>
              <button
                type="button"
                className={styles.woCloseBtn}
                onClick={closeWorkOrderModal}
              >
                Close
              </button>
              <button
                type="button"
                className={styles.woOpenBtn}
                onClick={handleOpenForm}
              >
                <span>Open Form</span>
                <ExternalLink size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AppointmentOverView;
