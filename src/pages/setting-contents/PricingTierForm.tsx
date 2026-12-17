import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import styles from "./settings.module.css";

// Schema
const schema = z.object({
  tierName: z.string().min(2, "Tier name is required"),
  status: z.enum(["Y", "N"]),
});

type FormData = z.infer<typeof schema>;

// Props
interface PricingTierFormProps {
  mode?: "add" | "edit";
  defaultValues?: Partial<FormData>;
  onSave: (data: FormData) => Promise<void>;
  onCancel?: () => void;
}

// Helper
const FieldError = ({ message }: { message?: string }) =>
  message ? <p className={styles.fieldError}>{message}</p> : null;

const Label = ({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) => (
  <span className={styles.label}>
    {children}
    {required && <span className={styles.required}> *</span>}
  </span>
);

const fieldMap: Record<string, keyof FormData> = {
  tier_name: "tierName",
};

// Component
export default function PricingTierForm({
  mode = "add",
  defaultValues,
  onSave,
  onCancel,
}: PricingTierFormProps) {
  const isEdit = mode === "edit";

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      tierName: "",
      status: "Y",
      ...defaultValues,
    },
  });

  const onSubmit = async (data: FormData) => {
    try {
      await onSave(data);
    } catch (error: any) {
      const apiErrors = error.response?.data?.errors;
      // console.log("^^^^ Api errors", apiErrors);
      if (apiErrors) {
        Object.entries(apiErrors).forEach(([field, messages]) => {
          const formField = fieldMap[field];

          if (formField) {
            setError(formField, {
              type: "server",
              message: Array.isArray(messages) ? messages[0] : messages,
            });
          }
        });
      }
    }
  };

  // Reset form when defaultValues change (e.g. opening edit with different Tier)
  useEffect(() => {
    // console.log("Default", defaultValues);
    reset({
      tierName: "",
      status: "Y",
      ...defaultValues,
    });
  }, [defaultValues, reset]);

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <>
      <h2 className={styles.title}>{isEdit ? "Edit Tier" : "Add Tier"}</h2>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className={styles.field}>
          {/* Full Name */}
          <div>
            <Label required>TIER NAME</Label>
            <input
              className={inp(!!errors.tierName)}
              placeholder="Kayleen Charco"
              {...register("tierName")}
            />
            <FieldError message={errors.tierName?.message} />
          </div>
        </div>

        {/* status */}
        {/* <div className={styles.field}>
          <label className={styles.label}>status</label>

          <div className={styles.radioGroup}>
            <label className={styles.radioLabel}>
              <input type="radio" value="Y" {...register("status")} />
              Yes
            </label>

            <label className={styles.radioLabel}>
              <input type="radio" value="N" {...register("status")} />
              No
            </label>
          </div>
        </div> */}

        {/* Actions */}
        <div className={styles.actions}>
          <button
            type="submit"
            className={styles.saveBtn}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Saving…" : isEdit ? "Update" : "Save"}
          </button>
          {isEdit && onCancel && (
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onCancel}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </>
  );
}
