import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import styles from "./settings.module.css";
import { useEffect, useMemo, useState } from "react";
import { apiCallWithToken } from "../../axios/apiCall";

const schema = z.object({
  make: z.string().min(1, "Make is required"),
  status: z.enum(["Y", "N"]),
});

type FormData = z.infer<typeof schema>;

interface ModelFormProps {
  defaultValues?: Partial<FormData>;
  onSave: (data: FormData) => Promise<void>;
  mode: string;
  onCancel?: () => void;
}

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

export default function VehicleMakeForm({
  mode = "add",
  defaultValues,
  onSave,
  onCancel,
}: ModelFormProps) {
  const isEdit = mode === "edit";

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      make: undefined,
      status: "Y",
      ...defaultValues,
    },
  });

  useEffect(() => {
    // console.log("Default ^^^", defaultValues);
    reset({
      make: '',
      status: "Y",
      ...defaultValues,
    });
    if (!defaultValues?.make) setValue("make", "" as any);
  }, [defaultValues, reset]);

  const submit = async (data: FormData) => {
    await onSave(data);
  };

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <>
      <h2 className={styles.title}>
        {(isEdit ? `Edit ` : `Add `) + 'Make'}
      </h2>
      <form onSubmit={handleSubmit(submit)}>
        {/* Make Name */}
        <div className={styles.field}>
          <Label required>Make NAME</Label>

          <input
            placeholder="e.g. Toyota"
            className={inp(!!errors.make)}
            {...register("make")}
          />
          <FieldError message={errors.make?.message} />
        </div>

        {/* status */}
        <div className={styles.field}>
          <Label required>status</Label>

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
        </div>

        {/* Actions */}
        <div className={styles.actions}>
          <button
            type="submit"
            className={styles.saveBtn}
            disabled={isSubmitting}
          >
            {isEdit
              ? isSubmitting
                ? "Updating..."
                : "Update"
              : isSubmitting
                ? "Saving..."
                : "Save"}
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
