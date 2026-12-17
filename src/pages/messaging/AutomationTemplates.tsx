import { useEffect, useState } from "react";
import { toast } from "sonner";

import TemplateEditor from "./TemplateEditor";
import styles from "./messaging.module.css";
import AutomationToggle from "./AutomationToggle";
import { apiCallWithToken } from "../../axios/apiCall";
import { getFirstErrorMessage } from "../../utils/helper";

const replacePlaceholders = (
  template: string,
  values: Record<string, string>,
) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, value),
    template || "",
  );

const toBoolean = (value: unknown) => {
  return value === true || value === 1 || value === "1" || value === "true";
};

const getFirstTemplate = (res: any) => {
  const data = res?.data;

  if (Array.isArray(data)) {
    return data[0] || null;
  }

  if (Array.isArray(data?.data)) {
    return data.data[0] || null;
  }

  if (data && typeof data === "object") {
    return data;
  }

  return null;
};

const AutomationTemplates = () => {
  const [bookingMessage, setBookingMessage] = useState("");
  const [pickupMessage, setPickupMessage] = useState("");
  const [reminderMessage, setReminderMessage] = useState("");
  const [reviewRequest, setReviewRequest] = useState("");

  const [bookingConfirmation, setBookingConfirmation] = useState(false);
  const [pickupConfirmation, setPickupConfirmation] = useState(false);

  const [feedbackRequest, setFeedbackRequest] = useState("");
  const [feedbackThankYou, setFeedbackThankYou] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchTemplates = async () => {
    try {
      setLoading(true);

      const res = await apiCallWithToken({
        url: "/messaging/templates",
        method: "GET",
      });
      console.log("res autometion", res);
      if (!res.success) {
        toast.error(res.message || "Failed to fetch templates");
        return;
      }

      const template = getFirstTemplate(res);

      if (!template) {
        toast.error("No template data found");
        return;
      }

      setBookingConfirmation(toBoolean(template.auto_booking_confirmation));

      setPickupConfirmation(toBoolean(template.auto_ready_for_pickup));

      setBookingMessage(template.booking_confirmation_text || "");
      setPickupMessage(template.ready_for_pickup_text || "");
      setReminderMessage(template.reminder_text || "");
      setReviewRequest(template.review_request_text || "");
      setFeedbackRequest(template.feedback_request_text || "");
      setFeedbackThankYou(template.feedback_autoreply_text || "");
    } catch (error: any) {
      console.error("Failed to fetch templates", error);

      const msg =
        getFirstErrorMessage(error) ||
        "Something went wrong while fetching templates";

      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const handleSave = async () => {
    const payload = {
      auto_booking_confirmation: bookingConfirmation,
      auto_ready_for_pickup: pickupConfirmation,
      booking_confirmation_text: bookingMessage,
      ready_for_pickup_text: pickupMessage,
      reminder_text: reminderMessage,
      review_request_text: reviewRequest,
      feedback_autoreply_text: feedbackThankYou,
      feedback_request_text: feedbackRequest,
    };

    try {
      setSaving(true);

      const res = await apiCallWithToken({
        url: "/messaging/update-template",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update templates");
        return;
      }

      toast.success(res.message || "Templates updated successfully");
      fetchTemplates();
    } catch (error: any) {
      console.error("Failed to update templates", error);

      const msg =
        getFirstErrorMessage(error) ||
        "Something went wrong while updating templates";

      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const bookingPreview = replacePlaceholders(bookingMessage, {
    service: "Car Detailing",
    address: "123 Auto Way NW",
    date: "Jun 25",
    time: "10:00 AM",
  });

  const pickupPreview = replacePlaceholders(pickupMessage, {
    vehicle: "2021 Honda Civic",
    year:"2026",
    make:"Chrysler",
    model:"Town & Country",
    service: "Car Detailing",
    address: "4634 16 Ave NW, Calgary",
  });

  const reminderPreview = replacePlaceholders(reminderMessage, {
    vehicle: "2021 Honda Civic",
    service: "Car Detailing",
    brand: "Happy Bays",
    date: "Jun 25",
    time: "10:00 AM",
  });

  const reviewPreview = replacePlaceholders(reviewRequest, {
    brand: "Happy Bays",
  });
  const feedbackRequestPreview = replacePlaceholders(feedbackRequest, {
    name: "2021 Honda Civic",
    service: "Car Detailing",
    brand: "Happy Bays",
  });

  const feedbackThankYouPreview = replacePlaceholders(feedbackThankYou, {
    name: "2021 Honda Civic",
    
   
  });


  return (
    <section className={styles.templateLayoutOuter}>
      <div className={styles.templateLayout}>
        <div className={styles.templateCard}>
          <h5 className={styles.sectionTitle}>GLOBAL AUTOMATION</h5>

          {loading ? (
            <p className="mb-0 text-muted">Loading templates...</p>
          ) : (
            <>
              <AutomationToggle
                title="Auto-Send Booking Confirmations (Global Default)"
                description="When on, new appointments send a confirmation message by default. When off, no booking confirmations are sent at all."
                checked={bookingConfirmation}
                onChange={setBookingConfirmation}
              />

              <AutomationToggle
                title="Auto-Send Ready-for-Pickup Message (Global Default)"
                description="When on, a ready-for-pickup message is sent when the office marks an appointment Completed. When off, none are sent."
                checked={pickupConfirmation}
                onChange={setPickupConfirmation}
              />
            </>
          )}
        </div>

        {!loading && (
          <>
            <TemplateEditor
              title="BOOKING CONFIRMATION"
              placeholders={["service", "address", "date", "time"]}
              value={bookingMessage}
              preview={bookingPreview}
              onChange={setBookingMessage}
            />

            <TemplateEditor
              title="Completed / Ready for Pickup"
              placeholders={["year", "make", "model", "service", "address"]}
              value={pickupMessage}
              preview={pickupPreview}
              onChange={setPickupMessage}
            />

            <TemplateEditor
              title="Reminder"
              placeholders={["vehicle", "service", "brand", "date", "time"]}
              value={reminderMessage}
              preview={reminderPreview}
              onChange={setReminderMessage}
            />

            <TemplateEditor
              title="Review Request"
              placeholders={["brand"]}
              value={reviewRequest}
              preview={reviewPreview}
              onChange={setReviewRequest}
            />

            <TemplateEditor
              title="Feedback Request"
              placeholders={["name", "brand", "service"]}
              value={feedbackRequest}
              preview={feedbackRequestPreview}
              onChange={setFeedbackRequest}
            />
            <TemplateEditor
              title="Feedback Thank You (auto-sent on reply)"
              placeholders={["name"]}
              value={feedbackThankYou}
              preview={feedbackThankYouPreview}
              onChange={setFeedbackThankYou}
            />

            <div className="text-end p-2">
              <button
                className={styles.saveBtn}
                type="button"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default AutomationTemplates;
