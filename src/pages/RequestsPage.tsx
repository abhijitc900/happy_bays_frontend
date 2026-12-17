import { useEffect, useState } from "react";
import "../App.css";
import { apiCallWithToken } from "../axios/apiCall";
import { useNavigate } from "react-router-dom";
import PageLoader from "../components/loader/PageLoader";
import styles from "../pages/appointment/appointment.module.css";
import { CalendarDays, Eye, Trash2 } from "lucide-react";

type RequestFilter = "pending" | "booked" | "declined" | "all";
const SERVICE_LABEL: Record<number, string> = {
  1: "DETAILING",
  2: "PPF",
  3: "TINTING",
};

const getPackageNames = (item: any): string[] => {
  const rd = item?.request_data || {};
  const named = (p: any) =>
    p?.pck_name ||
    p?.package_name ||
    (p?.mast_package_id ? `Package #${p.mast_package_id}` : "");

  return [
    ...(rd.base_packages || []).map(named),
    ...(rd.coating_packages || []).map(named),
    ...(rd.custom_packages || []).map(named),
  ].filter(Boolean);
};

const FILTER_TABS: { key: RequestFilter; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "booked", label: "Booked" },
  { key: "declined", label: "Declined" },
  { key: "all", label: "All" },
];

const EMPTY_TEXT: Record<RequestFilter, string> = {
  pending: "There are no online booking requests awaiting review right now.",
  booked: "No requests have been booked yet.",
  declined: "No requests have been declined.",
  all: "There are no online booking requests right now.",
};

const matchesFilter = (
  approveStatus: number | undefined,
  filter: RequestFilter,
) => {
  if (filter === "all") return true;
  if (filter === "booked") return approveStatus === 1;
  if (filter === "declined") return approveStatus === 2;
  return !approveStatus; // pending: 0 / undefined / null
};
const formatDate = (date?: string | null) => {
  if (!date) return "--";

  // "2026-11-28" -> local date (avoids the timezone off-by-one bug of new Date("2026-11-28"))
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;

  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const formatTime = (time?: string) => {
  if (!time) return "--";

  const [hours, minutes] = time.split(":");

  const hour = Number(hours);
  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;

  return `${hour12}:${minutes} ${period}`;
};

export default function RequestsPage() {
  const navigate = useNavigate();

  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [decliningId, setDecliningId] = useState<number | null>(null);
  const [hasFetched, setHasFetched] = useState(false);
  const [filter, setFilter] = useState<RequestFilter>("pending");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const openDelete = (id: number) => {
    setDeleteError("");
    setDeleteId(id);
  };

  const closeDelete = () => {
    if (!deleting) setDeleteId(null);
  };

  const confirmDelete = async () => {
    if (deleteId === null || deleting) return;

    setDeleting(true);
    setDeleteError("");

    try {
      const res: any = await apiCallWithToken({
        url: `/website-appointment-requests/${deleteId}`,
        method: "DELETE",
      });

      if (!res?.success) {
        setDeleteError(res?.message || "Could not delete this request.");
        return;
      }

      // remove it locally, so the list and tab counts update without a reload
      setRequests((prev) => prev.filter((r) => r.id !== deleteId));
      setDeleteId(null);
      window.dispatchEvent(new Event("requests-updated"));
    } catch (error) {
      console.error("Error deleting request", error);
      setDeleteError("Could not delete this request.");
    } finally {
      setDeleting(false);
    }
  };

  const fetchRequests = async (controller?: AbortController) => {
    setLoading(true);
    setHasFetched(false);
    try {
      const res: any = await apiCallWithToken({
        url: "/website-appointment-requests",
        signal: controller?.signal,
      });

      const list = Array.isArray(res?.data?.data?.data)
        ? res.data.data.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data)
            ? res.data
            : [];

      setRequests(list);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching requests", error);
        setRequests([]);
      }
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  };

  // Review & Book: opens the appointment form for this request
  // const handleEdit = (id: number) => {
  //   navigate("/review-booking-request", {
  //     state: {
  //       appointmentId: id,
  //       mode: "edit",
  //     },
  //   });
  // };
  const handleEdit = (item: any) => {
    navigate("/review-booking-request", {
      state: { requestId: item.id },
    });
  };

  // View Appointment: for requests that are already booked
  // const handleView = (id: number) => {
  //   navigate("/edit-appointment", {
  //     state: {
  //       appointmentId: id,
  //       mode: "view",
  //     },
  //   });
  // };
  const handleView = (appointmentId: number) => {
    navigate("/appointment-overview", {
      state: { appointmentId },
    });
  };
  const clickDecline = (id: number) => {
    setDecliningId(id);
  };

  const cancelDecline = () => {
    setDecliningId(null);
  };

  const confirmDecline = async (appointmentId?: number | null) => {
    await handleDecline(appointmentId);
    setDecliningId(null);
  };

  const handleDecline = async (appointmentId?: number | null) => {
    setLoading(true);

    try {
      const res: any = await apiCallWithToken({
        url: "/website-appointment-requests-declined",
        method: "POST",
        data: {
          appt_id: appointmentId,
          //  request_id: id,
          // approve_status: 2,
        },
      });

      if (!res.success) return;

      await fetchRequests();
      window.dispatchEvent(new Event("requests-updated"));
    } catch (error: any) {
      console.error("Error declining request", error);
    } finally {
      setLoading(false);
    }
  };

  const getApprovalStatusTag = (approveStatus?: number) => {
    if (approveStatus === 1) {
      return {
        label: "✓ BOOKED — ADDED TO CALENDAR",
        className: "approved",
      };
    }

    if (approveStatus === 2) {
      return {
        label: "DECLINED",
        className: "declined",
      };
    }

    return {
      label: "PENDING",
      className: "pending",
    };
  };

  const getInitials = (name?: string) => {
    if (!name) return "";

    return name
      .split(" ")
      .map((sp: string) => sp[0]?.toUpperCase())
      .join("")
      .slice(0, 3);
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchRequests(controller);

    return () => controller.abort();
  }, []);

  const counts: Record<RequestFilter, number> = {
    pending: requests.filter((r) => matchesFilter(r?.approve_status, "pending"))
      .length,
    booked: requests.filter((r) => matchesFilter(r?.approve_status, "booked"))
      .length,
    declined: requests.filter((r) =>
      matchesFilter(r?.approve_status, "declined"),
    ).length,
    all: requests.length,
  };

  const filteredRequests = requests.filter((r) =>
    matchesFilter(r?.approve_status, filter),
  );

  const hasNoRequests = hasFetched && !loading && filteredRequests.length === 0;

  return (
    <section className="page active d-flex flex-column request-page">
      <PageLoader loading={loading} />

      <div className="title-card card d-flex flex-row">
        <div className="w-100">
          <h3>Requests</h3>
          <p>Online booking requests awaiting review.</p>
        </div>

        {/* <button className="soft-btn text-nowrap">↺ Reset demo</button> */}
      </div>

      <div
        className={`card ${styles.requestFilters} mt-0`}
        role="tablist"
        aria-label="Filter requests"
      >
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filter === tab.key}
            className={`${styles.filterTab} ${
              filter === tab.key ? styles.filterTabActive : ""
            }`}
            onClick={() => {
              setFilter(tab.key);
              setDecliningId(null);
            }}
          >
            {tab.label}
            <span className={styles.filterCount}>{counts[tab.key]}</span>
          </button>
        ))}
      </div>

      <div
        className={`request-list flex-fill overflow-auto pe-2 ${
          hasNoRequests ? "request-list-empty" : ""
        }`}
      >
        {!hasFetched || loading ? (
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
        ) : hasNoRequests ? (
          <div className="empty-request-card card">
            <div className="empty-request-icon">📭</div>

            <h4>No requests found</h4>

            <p>{EMPTY_TEXT[filter]}</p>
          </div>
        ) : (
          // filteredRequests.map((item, index) => {
          //   const {
          //     appt_id,
          //     invoice_brand,
          //     customer,
          //     created_ago,
          //     make,
          //     make_model,
          //     appointment_date,
          //     appointment_pickup_time,
          //     appointment_packages,
          //     comment,
          //     approve_status,
          //   } = item || {};
          //   const isDefault = approve_status === 0;
          //   const isApproved = approve_status === 1;
          //   const isDeclined = approve_status === 2;
          //   const approvalTag = getApprovalStatusTag(approve_status);

          //   return (
          //     <article
          //       className={`request-card card ${
          //         isApproved ? "approvedCard" : isDeclined ? "declinedCard" : ""
          //       }`}
          //       key={appt_id || index}
          //     >
          //       <div className="request-top">
          //         <div>
          //           <div className="request-tags">
          //             <span className="circle-logo">
          //               {getInitials(invoice_brand?.brand_name)}
          //             </span>

          //             <div className="d-inline-flex flex-wrap gap-2">
          //               <span className="tag">
          //                 {invoice_brand?.brand_name || "--"}
          //               </span>

          //               <span className={`tag ${approvalTag.className}`}>
          //                 {approvalTag.label}
          //               </span>
          //             </div>
          //           </div>

          //           <h3>{customer?.customer_name || "--"}</h3>

          //           <p>
          //             <span>{customer?.customer_phone || "--"}</span>
          //             <br />
          //             {customer?.customer_email || "--"}
          //           </p>
          //         </div>

          //         <div className="vehicle">
          //           <span>Requested {created_ago || "--"}</span>

          //           <strong>
          //             {make?.make_name || "--"} {make_model?.model_name || ""}
          //           </strong>

          //           <b>DETAILING</b>
          //         </div>
          //       </div>

          //       <div className="request-info">
          //         <span>Preferred Date</span>
          //         <strong>
          //           {appointment_date || "--"}{" "}
          //           {formatTime(appointment_pickup_time)}
          //         </strong>

          //         <span>Package</span>
          //         <strong>
          //           {appointment_packages?.length
          //             ? appointment_packages
          //                 .map((pck: any) => pck?.pck_name)
          //                 .join(", ")
          //             : "--"}
          //         </strong>

          //         <span>Note</span>
          //         <em>{comment || "--"}</em>
          //       </div>

          //       <div
          //         className={
          //           decliningId === appt_id
          //             ? "request-actions-between"
          //             : "request-actions"
          //         }
          //       >
          //         {decliningId === appt_id ? (
          //           <>
          //             <span className="decline-text">
          //               Decline this request?
          //             </span>

          //             <div className="request-confirm-actions">
          //               <button
          //                 className="danger-btn"
          //                 onClick={() => confirmDecline(appt_id)}
          //               >
          //                 Yes, decline
          //               </button>

          //               <button className="cancel-btn" onClick={cancelDecline}>
          //                 Cancel
          //               </button>
          //             </div>
          //           </>
          //         ) : (
          //           <>
          //             {isDefault && (
          //               <>
          //                 <button
          //                   className="dark-btn d-inline-flex align-items-center gap-2"
          //                   onClick={() => handleEdit(appt_id)}
          //                 >
          //                   <svg
          //                     width="13"
          //                     height="13"
          //                     viewBox="0 0 24 24"
          //                     fill="none"
          //                     stroke="currentColor"
          //                     strokeWidth="2"
          //                     strokeLinecap="round"
          //                     strokeLinejoin="round"
          //                   >
          //                     <rect x="3" y="4" width="18" height="18" rx="2" />
          //                     <path d="M16 2v4M8 2v4M3 10h18" />
          //                   </svg>
          //                   Review &amp; Book
          //                 </button>

          //                 <button
          //                   className="muted-btn"
          //                   onClick={() => clickDecline(appt_id)}
          //                 >
          //                   Decline
          //                 </button>
          //               </>
          //             )}

          //             {isApproved && (
          //               <button
          //                 className={`d-inline-flex align-items-center gap-2 ${styles.viewBtn}`}
          //                 onClick={() => handleView(appt_id)}
          //               >
          //                 <svg
          //                   width="13"
          //                   height="13"
          //                   viewBox="0 0 24 24"
          //                   fill="none"
          //                   stroke="currentColor"
          //                   strokeWidth="2"
          //                   strokeLinecap="round"
          //                   strokeLinejoin="round"
          //                 >
          //                   <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          //                   <circle cx="12" cy="12" r="3" />
          //                 </svg>
          //                 View Appointment
          //               </button>
          //             )}
          //           </>
          //         )}
          //       </div>
          //     </article>
          //   );
          // })
          filteredRequests.map((item, index) => {
            const {
              id,
              appointment_id,
              customer_name,
              customer_phone,
              customer_email,
              created_ago,
              vehicle_year,
              vehicle_make,
              vehicle_model,
              appointment_date,
              service_id,
              comment,
              service,
              approve_status,
               request_from_name,
            } = item || {};
            
            const isDefault = !approve_status;
            const isApproved = approve_status === 1;
            const isDeclined = approve_status === 2;
            const approvalTag = getApprovalStatusTag(approve_status);
            const packageNames = getPackageNames(item);
            const vehicle =
              [vehicle_year, vehicle_make, vehicle_model]
                .filter(Boolean)
                .join(" ") || "--";

            return (
              <article
                className={`request-card card ${
                  isApproved ? "approvedCard" : isDeclined ? "declinedCard" : ""
                }`}
                key={id || index}
              >
                <div className="request-top">
                  <div>
                    <div className="request-tags">
                      <span className="circle-logo">
                        {getInitials(request_from_name)}
                      </span>
                      <span
                        style={{
                          display: "inline-flex",
                          borderRadius: "10px",
                          background: "#eef2f7",
                          color: "#244263",
                          padding: "3px 6px",
                          fontSize: "11px",
                          fontWeight: 500,
                        }}
                      >
                        {request_from_name || "--"}
                      </span>
                      <div className="d-inline-flex flex-wrap gap-2">
                        <span className={`tag ${approvalTag.className}`}>
                          {approvalTag.label}
                        </span>
                      </div>
                    </div>

                    <h3>{customer_name || "--"}</h3>

                    <p>
                      <span>{customer_phone || "--"}</span>
                      <br />
                      {customer_email || "--"}
                    </p>
                  </div>

                  <div className="vehicle">
                    <div className="d-flex w-100 align-items-center justify-content-end gap-1">
                      <span className="mb-0">Requested {created_ago || "--"}</span>

                      <button
                        type="button"
                        className={styles.deleteBtn1}
                        onClick={() => openDelete(id)}
                        aria-label="Delete request"
                        title="Delete request"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <strong>{vehicle}</strong>
                    <b>{SERVICE_LABEL[service_id] || "--"}</b>
                  </div>
                </div>

                <div className="request-info">
                  <span>Preferred Date</span>
                  <strong>{formatDate(appointment_date) || "--"}</strong>

                  <span>Package</span>
                  <strong>
                    {packageNames.length ? packageNames.join(", ") : "--"}
                  </strong>

                  <span>Note</span>
                  <em>{comment || "--"}</em>
                </div>

                <div
                  className={
                    decliningId === id
                      ? "request-actions-between"
                      : "request-actions"
                  }
                >
                  {decliningId === id ? (
                    <>
                      <span className="decline-text">
                        Decline this request?
                      </span>
                      <div className="request-confirm-actions">
                        <button
                          className="danger-btn"
                          onClick={() => confirmDecline(id)}
                        >
                          Yes, decline
                        </button>
                        <button className="cancel-btn" onClick={cancelDecline}>
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {isDefault && (
                        <>
                          <button
                            className="dark-btn d-inline-flex align-items-center gap-2"
                            onClick={() => handleEdit(item)}
                          >
                            {/* keep your existing calendar svg here */}
                            <CalendarDays size={13} />
                            Review &amp; Book
                          </button>
                          <button
                            className="muted-btn"
                            onClick={() => clickDecline(id)}
                          >
                            Decline
                          </button>
                        </>
                      )}

                      {isApproved && appointment_id && (
                        <button
                          className={`d-inline-flex align-items-center gap-2 ${styles.viewBtn}`}
                          onClick={() => handleView(appointment_id)}
                        >
                          {/* keep your existing eye svg here */}
                          <Eye size={13} />
                          View Appointment
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
      {deleteId !== null && (
        <div
          className={styles.modalOverlay}
          onClick={closeDelete}
          onKeyDown={(e) => e.key === "Escape" && closeDelete()}
        >
          <div
            className={styles.modalBox}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h5 id="delete-title">
              Delete this request? This cannot be undone.
            </h5>

            {deleteError && <p className="text-danger mb-0">{deleteError}</p>}

            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalCancel}
                onClick={closeDelete}
                disabled={deleting}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.modalDelete}
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
