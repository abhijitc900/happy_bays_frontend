import { CalendarDays, FileText, RotateCcw, Users } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import styles from "./FeedbackConversationModal.module.css";
import { apiCallWithToken } from "../../axios/apiCall";
import GenerateInvoiceModal from "./GenerateInvoiceModal";
import FeedbackConversationModal_New from "./FeedbackConversationModal_New";

interface FeedbackConversationModalProps {
  show?: boolean;
  onClose: () => void;
  appointmentId: number | null;
  brandId?: number | string | null;
  info?: any; // Add this line to accept the info prop
  selectedFilter?: string;
  onStatusChange?: (apptId: number, status: number) => void;
  initialStatus?: number;
}

// interface RawStaffSender {
//   emp_id: number;
//   emp_fname: string;
//   emp_lname: string;
// }

// interface RawFeedbackMessage {
//   appointment_id: number;
//   message: string;
//   created_at: string;
//   sent_by: number;
//   sent_to: number;
//   sender?: RawStaffSender | null;
// }

// interface RawAutomatedMessage {
//   id: number;
//   brand_id: number;
//   message: string;
//   sent_at: string;
// }

// interface ConversationMessage {
//   id: string;
//   sender: "admin" | "customer" | "system";
//   senderName: string;
//   message: string;
//   time: string;
//   sortKey: number;
//   pending?: boolean;
// }
type InvoiceItem = {
  id?: number | string;
  invoice_id?: number | string;
  appt_id?: number | string;
  invoice_code?: number | string;
  invoice_date?: string;
  customer_name?: string;
  customer_phone?: string;
  gross_total?: number | string;
  total?: number | string;
  service_name?: string;

  car_color?: string;
  car_plate_no?: string;
  plate_no?: string;
  plate_number?: string;
  plate?: string;

  discount_type?: "FIXED" | "PERCENTAGE" | "amount" | "percent" | "$" | "%";
  discount_value?: number | string;
  discount?: number | string;

  service?: {
    service_id?: number;
    service_name?: string;
  };

  customer?: {
    customer_name?: string;
    customer_phone?: string;
  };
};
interface AutomatedMessage {
  brand_id: number;
  id: number;
  message: string;
  sent_at: string;
}
interface FeedbackMessage {
  appointment_id: number;
  message: string;
  created_at: string;
  sent_by: number;
  sent_to: number;
  sender?: {
    emp_id: number;
    emp_fname: string;
    emp_lname: string;
  } | null;
}
interface ConversationDetails {
  automated_msg?: AutomatedMessage | null;
  feedback_msgs: FeedbackMessage[];
  status?: number;
}
const formatTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    day: "numeric",
    hour12: true,
  });
type ConversationItem = FeedbackMessage & { isAutomated: boolean };
const FeedbackConversationModal = ({
  show = true,
  onClose,
  appointmentId,
  brandId,
  info,
  selectedFilter,
  onStatusChange,
  initialStatus,
}: FeedbackConversationModalProps) => {
  console.log("info", selectedFilter);
  const navigate = useNavigate();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [reply, setReply] = useState("");
  const [isClosed, setIsClosed] = useState(false);

  const [conversationDetails, setConversationDetails] =
    useState<ConversationDetails | null>(null);
  const [messages, setMessages] = useState<FeedbackMessage[]>([]);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);

  // const appointment = conversationDetails?.appointment || {};
  // const customer = appointment.customer || {};
  // const customerName = customer.customer_name || customer.name || "Customer";
  // const vehicle =
  //   [
  //     appointment.appt_car_year,
  //     appointment.make?.make_name,
  //     appointment.make_model?.model_name,
  //   ]
  //     .filter(Boolean)
  //     .join(" ") || "Vehicle not added";

  // const fetchConversationDetails = async () => {
  //   if (!appointmentId) {
  //     toast.error("Appointment ID is missing");
  //     return;
  //   }
  //   if (!brandId) {
  //     toast.error("Brand ID is missing");
  //     return;
  //   }

  //   try {
  //     const res = await apiCallWithToken({
  //       url: "/messaging/request_feedback_details",
  //       method: "POST",
  //       data: { appt_id: appointmentId, brand_id: Number(brandId) },
  //     });
  //     console.log("details", res);

  //     if (!res.success) {
  //       toast.error(res.message || "Failed to fetch conversation details");
  //       return;
  //     }

  //     setConversationDetails(res.data?.data || res.data || {});
  //   } catch (error) {
  //     console.error("Failed to fetch conversation details", error);
  //     toast.error("Something went wrong while fetching conversation details");
  //   }
  // };
  const [statusUpdating, setStatusUpdating] = useState(false);

  const updateConversationStatus = async (status: 1 | 2) => {
    if (!appointmentId) {
      toast.error("Appointment ID is missing");
      return;
    }

    try {
      setStatusUpdating(true);

      const res = await apiCallWithToken({
        url: "/messaging/update-conversation-status",
        method: "POST",
        data: { appt_id: appointmentId, status: String(status) },
      });
      console.log("update status response:", res);
      if (!res.success) {
        toast.error(res.message || "Failed to update conversation status");
        return;
      }

      setIsClosed(status === 2);
      onStatusChange?.(appointmentId, status); // ✅ parent ko batao
      // toast.success(
      //   status === 2 ? "Conversation closed" : "Conversation reopened",
      // );
    } catch (error) {
      console.error("Failed to update conversation status", error);
      // toast.error("Something went wrong while updating status");
    } finally {
      setStatusUpdating(false);
    }
  };
  const fetchConversationMessages = async (silent = false) => {
    if (!appointmentId) {
      toast.error("Appointment ID is missing");
      return;
    }

    try {
      if (!silent) setConversationLoading(true);
      const res = await apiCallWithToken({
        url: `/messaging/view-conversation/${appointmentId}`,
        method: "GET",
      });

      if (!res.success) {
        toast.error(res.message || "Failed to fetch conversation");
        return;
      }

      const details = res.data?.data || res.data || {};
      setConversationDetails(details);
      const conversationStatus =
        details?.status ?? details?.last_feedback_req?.status ?? initialStatus;

      setIsClosed(conversationStatus === 2);
      console.log("conversation details", details);
    } catch (error) {
      console.error("Failed to fetch conversation:", error);
      toast.error("Something went wrong while fetching conversation");
    } finally {
      setConversationLoading(false);
    }
  };

  const handleSendReply = async () => {
    if (!appointmentId) {
      toast.error("Appointment ID is missing");
      return;
    }

    const message = reply.trim();
    if (!message) return;

    const optimisticMessage: FeedbackMessage = {
      appointment_id: appointmentId,
      message,
      created_at: new Date().toISOString(),
      sent_by: 1,
      sent_to: 0,
      sender: null,
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setReply("");

    try {
      setSendingReply(true);

      const res = await apiCallWithToken({
        url: "/messaging/send-chat-message",
        method: "POST",
        data: { appt_id: appointmentId, message },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to send message");
        setMessages((prev) =>
          prev.filter(
            (item) => item.created_at !== optimisticMessage.created_at,
          ),
        );
        setReply(message);
        return;
      }
      await fetchConversationMessages(true);
    } catch (error) {
      toast.error("Something went wrong while sending message");
      setMessages((prev) =>
        prev.filter((item) => item.created_at !== optimisticMessage.created_at),
      );
      setReply(message);
    } finally {
      setSendingReply(false);
    }
  };

  // useEffect(() => {
  //   // if (!show || !appointmentId || !brandId) return;
  //   if (!show || !appointmentId) return;
  //   // fetchConversationDetails();
  //   // fetchConversationMessages();
  //   // fetchConversationMessages();
  //   const interval = setInterval(() => {
  //   fetchConversationMessages(true); // silent = true, taaki loading spinner na dikhe
  // }, 1000); // har 5 second me refetch

  // return () => clearInterval(interval);
  // }, [show, appointmentId, brandId]);
  useEffect(() => {
  if (!show || !appointmentId) return;
  fetchConversationMessages(); // silent = false (default), loading state dikhega
}, [show, appointmentId, brandId]);

// Polling — sirf background refresh, silent
useEffect(() => {
  if (!show || !appointmentId) return;

  const interval = setInterval(() => {
    fetchConversationMessages(true); // silent, taaki spinner na dikhe
  }, 10000);

  return () => clearInterval(interval);
}, [show, appointmentId]);
const prevMessageCountRef = useRef(0);
    useEffect(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [conversationDetails]);
  // const automatedIndex = useMemo(() => {
  //   const autoTime = conversationDetails?.automated_msg?.sent_at;
  //   if (!autoTime || !conversationDetails?.feedback_msgs?.length) return -1;

  //   const autoMs = new Date(autoTime).getTime();
  //   let closestIndex = -1;
  //   let closestDiff = Infinity;

  //   conversationDetails.feedback_msgs.forEach((msg, idx) => {
  //     const diff = Math.abs(new Date(msg.created_at).getTime() - autoMs);
  //     if (diff < closestDiff) {
  //       closestDiff = diff;
  //       closestIndex = idx;
  //     }
  //   });

  //   return closestIndex;
  // }, [conversationDetails]);
  const allMessages: ConversationItem[] = useMemo(() => {
    const feedbackMsgs = conversationDetails?.feedback_msgs ?? [];
   

    const mapped: ConversationItem[] = feedbackMsgs.map((msg) => ({
      ...msg,
      isAutomated: false,
    }));

    const showAutomated =
      selectedFilter !== "awaiting-reply" && conversationDetails?.automated_msg;

    if (showAutomated) {
      const auto = conversationDetails!.automated_msg!;
      mapped.push({
        appointment_id: appointmentId ?? 0,
        message: auto.message,
        created_at: auto.sent_at,
        sent_by: -1, // sentinel so it never matches isAdmin
        sent_to: 0,
        sender: null,
        isAutomated: true,
      });
    }

    return mapped.sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }, [conversationDetails, selectedFilter, appointmentId]);

  if (!show) return null;

  const characterCount = reply.length;
  const smsSegments =
    characterCount === 0 ? 0 : Math.ceil(characterCount / 153);
  const exceedsSingleSms = smsSegments > 1;
  // Last message nikaalo (allMessages already sorted by time hai)
  const hasCustomerMessage = allMessages.some(
  (item) => !item.isAutomated && item.sent_by !== 0 && item.sent_by !== 1,
);

const hideReplyControls = !hasCustomerMessage;
console.log(selectedFilter)
  return (
    <>
      <div className={`modal-backdrop fade show ${styles.modalBackdrop}`} />

      <div className={`modal d-block ${styles.modal}`} tabIndex={-1}>
        <div
          className={`modal-dialog modal-dialog-centered ${styles.modalDialog}`}
        >
          <div
            className={`modal-content border-0 shadow ${styles.modalContent}`}
          >
            {/* Header */}
            <div
              className={`modal-header border-bottom px-4 py-3 ${styles.modalHeader}`}
            >
              <div className={styles.headerContent}>
                <div className="d-flex gap-2">
                  <h5
                    className={`modal-title fw-semibold mb-1 ${styles.modalTitle}`}
                  >
                    Feedback Conversation
                  </h5>
                  {isClosed && (
                    <span className="close-badge text-uppercase align-self-center">
                      Closed
                    </span>
                  )}
                </div>

                {selectedFilter === "awaiting-reply" && (
                  <div className="small text-secondary">
                    {info?.customerName} · {info?.vehicle}
                  </div>
                )}
                <div className="d-flex gap-2 conversation-tab mt-3">
                  <button
                    type="button"
                    className="conversation-btn"
                    onClick={() =>
                      navigate("/appointment-overview", {
                        state: { appointmentId },
                      })
                    }
                  >
                    <CalendarDays size={14} />
                    <span>Appointment</span>
                  </button>
                  <button
                    type="button"
                    className="conversation-btn"
                    onClick={() => navigate(`/invoice/${appointmentId}`)}
                  >
                    <FileText size={14} />
                    <span>Invoice</span>
                  </button>

                  <button
                    type="button"
                    className="conversation-btn"
                    onClick={() => navigate("/customer-details")}
                  >
                    <Users size={14} />
                    <span>Customer</span>
                  </button>
                </div>
              </div>
              {/* <GenerateInvoiceModal
                    isOpen={isInvoiceModalOpen}
                    onClose={() => setIsInvoiceModalOpen(false)}
                    infoDataLoading={false}
                    info={invoiceInfo}
                    loading={false}
                  /> */}

              <button
                type="button"
                className="btn-close align-self-start mt-1"
                aria-label="Close"
                onClick={onClose}
              />
            </div>

            {/* Conversation */}
            <div className={`px-4 py-3 ${styles.messageContainer}`}>
              {conversationLoading ? (
                <div className="text-center py-4 text-secondary">
                  Loading conversation...
                </div>
              ) : allMessages?.length === 0 ? (
                <div className="text-center py-4 text-secondary">
                  No messages yet.
                </div>
              ) : (
                allMessages.map((item, index) => {
                  const isAutomated = item.isAutomated; // treat automated as admin-styled
                  const isAdmin = item.sent_by === 1 || isAutomated;
                  const isSystem = item.sent_by === 0;

                  return (
                    <div
                      key={item.appointment_id}
                      className={`${styles.messageRow} ${
                        isAdmin
                          ? styles.adminMessage
                          : isSystem
                            ? styles.systemMessage
                            : styles.customerMessage
                      }`}
                    >
                      <div
                        className={`${styles.messageWrapper} ${
                          isAdmin
                            ? styles.adminWrapper
                            : isSystem
                              ? styles.systemWrapper
                              : styles.customerWrapper
                        }`}
                      >
                        <div className={styles.messageSender}>
                          {selectedFilter === "awaiting-reply" ? (
                            item.sender?.emp_fname
                          ) : isAutomated ? (
                            <>
                              <span className={styles.messageSenderAuto}>
                                Auto
                              </span>
                              <span>Automated</span>
                            </>
                          ) : (
                            item.sender?.emp_fname
                          )}
                        </div>
                        <div className={styles.messageBubble}>
                          {item.message}
                        </div>
                        {item.created_at && (
                          <div className={styles.messageTime}>
                            {formatTime(item.created_at)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Reply Section */}
            <div className="border-top px-4 pt-3 pb-3">
              {isClosed && (
                <div className="border rounded-3 d-flex align-items-center justify-content-center py-2 text-center mb-1">
                  <p className="mb-0 small text-primary-emphasis">
                    This conversation is closed. Reopen to continue the
                    discussion.
                  </p>
                </div>
              )}

              {hideReplyControls && (
                <>
                  <textarea
                    className={`form-control ${styles.replyTextarea}`}
                    rows={3}
                    value={reply}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                      setReply(e.target.value)
                    }
                    placeholder={
                      isClosed
                        ? "Conversation is closed - reopen to reply"
                        : "Type a reply... (⌘↵ to send)"
                    }
                    disabled={isClosed}
                  />

                  {reply.length > 0 && !isClosed && (
                    <div className="text-start mt-1">
                      <small
                        className={
                          exceedsSingleSms ? "text-hb-orange" : "text-secondary"
                        }
                      >
                        {characterCount} chars · {smsSegments}{" "}
                        {smsSegments === 1 ? "segment" : "segments"}
                        {exceedsSingleSms && " · exceeds single SMS"}
                      </small>
                    </div>
                  )}
                </>
              )}

              {/* <div className="d-flex justify-content-end gap-2 mt-3">
                {!isClosed ? (
                  <>
                    <button
                      type="button"
                      className={`btn text-white px-3 ${styles.sendButton} ${
                        reply.trim()
                          ? styles.sendButtonActive
                          : styles.sendButtonDisabled
                      }`}
                      onClick={handleSendReply}
                      disabled={!reply.trim()}
                    >
                      <i className="bi bi-send me-1" />
                      Send Reply
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={`rounded-3 px-3 py-1 d-inline-flex align-items-center gap-1 fw-semibold ${styles.completeBtn}`}
                    onClick={() => updateConversationStatus(1)}
                    disabled={statusUpdating}
                  >
                    <RotateCcw size={14} />
                    Reopen Conversation
                  </button>
                )}
              </div> */}
              <div className="d-flex justify-content-end gap-2 mt-3">
                {!isClosed ? (
                  <>
                    {/* {hideReplyControls && (
                      <button
                        type="button"
                        className={`btn btn-outline-secondary px-3 ${styles.actionButton}`}
                        onClick={() => updateConversationStatus(2)}
                        disabled={statusUpdating}
                      >
                        Mark Closed
                      </button>
                    )} */}

                    {hideReplyControls && (
                      <button
                        type="button"
                        className={`btn text-white px-3 ${styles.sendButton} ${
                          reply.trim()
                            ? styles.sendButtonActive
                            : styles.sendButtonDisabled
                        }`}
                        onClick={handleSendReply}
                        disabled={!reply.trim()}
                      >
                        <i className="bi bi-send me-1" />
                        Send Reply
                      </button>
                   )}
                  </>
                ) : (
                  <button
                    type="button"
                    className={`rounded-3 px-3 py-1 d-inline-flex align-items-center gap-1 fw-semibold ${styles.completeBtn}`}
                    onClick={() => updateConversationStatus(1)}
                    disabled={statusUpdating}
                  >
                    <RotateCcw size={14} />
                    Reopen Conversation
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
        {/* <FeedbackConversationModal_New appointmentId={appointmentId || 0} /> */}
      </div>
    </>
  );
};

export default FeedbackConversationModal;
