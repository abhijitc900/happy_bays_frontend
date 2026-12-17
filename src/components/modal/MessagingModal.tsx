import { useState } from "react";
import styles from "./messagingModal.module.css";

type Brand = {
  id: number;
  brand_name: string;
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSend: (values: {
    brand_id: number;
    send_via: string;
    message: string;
  }) => void;
  loading?: boolean;
  // appointment info
  customerName: string;
  carDetails: string; // "2021 Nissan Kicks · Car Detailing"
  phone: string;
  brands: Brand[];
  defaultBrandId?: number;
  messageTemplate?: string; // "Thank you for choosing {brand}! We would love your feedback: [review link]"
};

export default function MessagingModal({
  isOpen,
  onClose,
  onSend,
  loading = false,
  customerName,
  carDetails,
  phone,
  brands,
  defaultBrandId,
  messageTemplate,
}: Props) {
  const [selectedBrandId, setSelectedBrandId] = useState<number>(
    defaultBrandId ?? brands[0]?.id ?? 0,
  );
  const [sendVia, setSendVia] = useState<"Sms" | "Email">("Sms");

  const selectedBrand = brands.find((b) => b.id === selectedBrandId);

  const message =
    messageTemplate?.replace("{brand}", selectedBrand?.brand_name ?? "") ??
    `Thank you for choosing ${selectedBrand?.brand_name ?? ""}! We would love your feedback: [review link]`;

  const handleSend = () => {
    onSend({ brand_id: selectedBrandId, send_via: sendVia, message });
  };

  if (!isOpen) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className={styles.header}>
          <h2 className={styles.title}>Request Review</h2>
          <button type="button" className={styles.closeBtn} onClick={onClose}>
            ×
          </button>
        </div>

        {/* Customer info */}
        <div className={styles.customerBox}>
          <strong className={styles.customerName}>{customerName}</strong>
          <p className={styles.customerSub}>{carDetails}</p>
          <p className={styles.customerSub}>{phone}</p>
        </div>

        {/* Brand */}
        <div className={styles.section}>
          <label className={styles.sectionLabel}>BRAND</label>
          <div className={styles.brandGroup}>
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`${styles.brandBtn} ${selectedBrandId === b.id ? styles.brandBtnActive : ""}`}
                onClick={() => setSelectedBrandId(b.id)}
              >
                {b.brand_name}
              </button>
            ))}
          </div>
        </div>

        {/* Send Via */}
        <div className={styles.section}>
          <label className={styles.sectionLabel}>SEND VIA</label>
          <div className={styles.sendViaGroup}>
            {(["Sms", "Email"] as const).map((v) => (
              <button
                key={v}
                type="button"
                className={`${styles.sendViaBtn} ${sendVia === v ? styles.sendViaBtnActive : ""}`}
                onClick={() => setSendVia(v)}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        {/* Message preview */}
        <div className={styles.section}>
          <label className={styles.sectionLabel}>MESSAGE PREVIEW</label>
          <div className={styles.messagePreview}>
            <p>{message}</p>
          </div>
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.sendBtn}
            onClick={handleSend}
            disabled={loading}
          >
            {loading ? (
              "Sending…"
            ) : (
              <>
                <span>➤</span> Send
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
