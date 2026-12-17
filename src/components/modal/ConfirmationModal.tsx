import { AlertTriangle, X } from "lucide-react";
import styles from "./modal.module.css";

type Props = {
  open: boolean;
  title?: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function ConfirmModal({
  open,
  title = "Delete Employee?",
  message = "You will not be able to recover this record data!",
  confirmText = "Yes, Delete",
  cancelText = "Cancel",
  loading = false,
  onConfirm,
  onCancel,
}: Props) {
  if (!open) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        <button className={styles.close} onClick={onCancel} disabled={loading}>
          <X size={18} />
        </button>

        <div className={styles.iconWrap}>
          <AlertTriangle size={28} />
        </div>

        <h2>{title}</h2>

        <p>{message}</p>

        <div className={styles.actions}>
          <button
            className={styles.cancel}
            onClick={onCancel}
            disabled={loading}
          >
            {cancelText}
          </button>

          <button
            className={styles.delete}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? "Deleting..." : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
