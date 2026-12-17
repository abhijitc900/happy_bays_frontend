import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { MessageSquareText, Pencil } from "lucide-react";
import { toast } from "sonner";
import styles from "./customernotes.module.css";
import { apiCallWithToken } from "../../axios/apiCall";
import { getFirstErrorMessage } from "../../utils/helper";

interface CustomerNotesProps {

  appointmentId: number;
  
  value?: string;
  
  onSaved?: (newValue: string) => void;
 
  sourceLabel?: string;

  disabled?: boolean;
}

export default function CustomerNotes({
  appointmentId,
  value = "",
  onSaved,
  sourceLabel = "From work order",
  disabled = false,
}: CustomerNotesProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState(value);
  const [savedValue, setSavedValue] = useState(value); // internal source of truth
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const textareaId = useId();

  // Sync incoming value (e.g. when parent loads the appointment)
  useEffect(() => {
    setSavedValue(value);
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing]);

  const startEditing = () => {
    if (!disabled && !saving) setEditing(true);
  };

  const cancelEditing = () => {
    setDraft(savedValue);
    setEditing(false);
  };

  const finishEditing = async () => {
    const trimmed = draft.trim();

    // No change → just close
    if (trimmed === savedValue.trim()) {
      setEditing(false);
      return;
    }

    try {
      setSaving(true);
      const res = await apiCallWithToken({
        url: "appointments/update-customer-notes",
        method: "POST",
        data: {
          appointment_id: appointmentId,
          customer_notes: trimmed || null,
        },
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update customer notes");
        return; // keep editor open
      }

      setSavedValue(trimmed);
      setDraft(trimmed);
      setEditing(false);
      toast.success(res.message || "Customer notes updated");
      onSaved?.(trimmed);
    } catch (e) {
      toast.error(getFirstErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      cancelEditing();
    }
  };

  return (
    <section className={styles.card} aria-label="Customer notes">
      <div className={styles.header}>
        <div>
          <div className={styles.title}>
            <MessageSquareText size={14} aria-hidden="true" />
            <span>Customer Notes</span>
          </div>
          {editing && (
            <div className={styles.subtitle}>
              Manual update requested by customer
            </div>
          )}
        </div>

        {editing ? (
          <button
            type="button"
            className={styles.doneBtn}
            onClick={finishEditing}
            disabled={saving}
          >
            {saving ? "Saving…" : "Done"}
          </button>
        ) : (
          <div className={styles.actions}>
            {sourceLabel && <span className={styles.badge}>{sourceLabel}</span>}
            {!disabled && (
              <button
                type="button"
                className={styles.editBtn}
                onClick={startEditing}
                aria-label="Edit customer notes"
                title="Edit customer notes"
              >
                <Pencil size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <>
          <label className={styles.srOnly} htmlFor={textareaId}>
            Customer notes
          </label>
          <textarea
            id={textareaId}
            ref={textareaRef}
            className={styles.textarea}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={3}
          />
          <p className={styles.hint}>
            This remains a customer note and will stay separate from staff-only
            internal notes.
          </p>
        </>
      ) : (
        <p className={savedValue ? styles.text : `${styles.text} ${styles.textEmpty}`}>
          {savedValue || "No customer notes yet."}
        </p>
      )}
    </section>
  );
}