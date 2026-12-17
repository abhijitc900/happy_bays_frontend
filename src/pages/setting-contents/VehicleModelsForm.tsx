import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import styles from "./settings.module.css";
import { useEffect, useMemo, useState } from "react";

const schema = z.object({
  make: z.number().min(1, "Please select a model make"),
  modelName: z.string().min(1, "Model name is required"),
  status: z.enum(["Y", "N"]),
});

type FormData = z.infer<typeof schema>;
interface ModelFormProps {
  defaultValues?: Partial<FormData>;
  makeOptions: any;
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

export default function VehicleModelForm({
  mode = "add",
  defaultValues,
  makeOptions,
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
      modelName: "",
      status: "Y",
      ...defaultValues,
    },
  });

  useEffect(() => {
    // console.log("Default ^^^", defaultValues);
    reset({
      make: undefined,
      modelName: "",
      status: "Y",
      ...defaultValues,
    });
    if (!defaultValues?.make) setValue("make", "" as any);
  }, [defaultValues, reset]);

  const submit = async (data: FormData) => {
    // console.log('Dataaaaaa', data)
    await onSave(data);
  };

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <>
      <h2 className={styles.title}>{(isEdit ? `Edit ` : `Add `) + "Model"}</h2>
      <form onSubmit={handleSubmit(submit)}>
        {/* Make */}
        <div className={styles.field}>
          <Label required>MAKE</Label>

          <select
            className={inp(!!errors.make)}
            {...register("make", { valueAsNumber: true })}
          >
            <option value="">— Select Make —</option>

            {makeOptions?.map((make: { label: string; value: number }) => (
              <option key={make.value} value={make.value}>
                {make.label}
              </option>
            ))}
          </select>
          <FieldError message={errors.make?.message} />
        </div>

        {/* Model Name */}
        <div className={styles.field}>
          <Label required>MODEL NAME</Label>

          <input
            placeholder="e.g. RAV4"
            className={inp(!!errors.modelName)}
            {...register("modelName")}
          />
          <FieldError message={errors.modelName?.message} />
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
