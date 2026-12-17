import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import styles from "./settings.module.css";
import { Eye, EyeOff } from "lucide-react";
import { getFirstErrorMessage } from "../../utils/helper";
import { toast } from "sonner";
import { apiCallWithToken } from "../../axios/apiCall";
import useDebounce from "../../hooks/useDebounce";

const createSchema = (mode: "add" | "edit") =>
  z
    .object({
      // Hidden field (no input in the form), so keep it lenient
      emp_status: z.number().optional(),
      fullName: z
        .string()
        .min(2, "Full name is required")
        .regex(/^[A-Za-z\s'-]+$/, "Only letters are allowed"),
      userName: z
        .string()
        .trim()
        .min(1, "Username is required")
        .max(15, "Username must be at most 15 characters"),
      phone: z.string().regex(/^\d{10}$/, "Enter a valid phone number"),
      email: z.string().email("Enter a valid email"),
      password:
        mode === "add"
          ? z
              .string()
              .min(1, "Password is required")
              .min(8, "Password must be at least 8 characters")
          : z
              .string()
              .nullish()
              .refine(
                (val) => !val || val.length >= 8,
                "Password must be at least 8 characters",
              ),
      role: z.enum(["A", "E", "C"]),
      assignedService: z.string().nullish(),
    })
    .superRefine((data, ctx) => {
      if (data.role === "C" && !data.assignedService) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["assignedService"],
          message: "Assigned service is required.",
        });
      }
    });

type FormData = z.infer<ReturnType<typeof createSchema>>;

const ROLES = [
  { label: "Admin", value: "A", color: "#B91C1C" },
  { label: "Employee", value: "E", color: "#1D4ED8" },
  { label: "Contractor", value: "C", color: "#6D28D9" },
] as const;

// Role meta
const ROLE_HINTS: Record<string, string> = {
  A: "Can delete invoices & appointments.",
  E: "Cannot delete invoices or appointments.",
  // C: "Contractor sees only this service's appointments.",
};

// Shape of an item returned by GET /master-services
interface MasterService {
  service_id: number;
  service_name: string;
  default_brand?: {
    id: number;
    brand_name: string;
  } | null;
}

// Props
interface EmployeeFormProps {
  mode?: "add" | "edit";
  employeeId?: number;
  defaultValues?: Partial<FormData>;
  onSave: (data: FormData) => Promise<void>;
  onCancel?: () => void;
  /** Optional: called after a successful save so the parent can reset its own state */
  onSaved?: () => void;
}

// Helpers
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
  emp_emailid: "email",
  emp_name: "fullName",
  emp_username: "userName",
  emp_phoneno: "phone",
  emp_password: "password",
  service_ids: "assignedService",
};

// Converts whatever the API/parent passes into values that always pass the schema's types.
// Prevents null / number / undefined from silently failing validation.
const normalizeValues = (v?: Partial<FormData>): FormData => ({
  emp_status: Number(v?.emp_status ?? 0) || 0,
  fullName: v?.fullName ?? "",
  userName: v?.userName ?? "",
  phone: String(v?.phone ?? "")
    .replace(/\D/g, "")
    .slice(-10),
  email: v?.email ?? "",
  role: (["A", "E", "C"] as const).includes(v?.role as "A" | "E" | "C")
    ? (v!.role as "A" | "E" | "C")
    : "E",
  password: "", // never prefill the password
  assignedService:
    v?.assignedService != null ? String(v.assignedService) : "",
});

// Component
export default function EmployeeForm({
  mode = "add",
  employeeId,
  defaultValues,
  onSave,
  onCancel,
  onSaved,
}: EmployeeFormProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [services, setServices] = useState<MasterService[]>([]);
  const [servicesLoading, setServicesLoading] = useState(false);

  // The form keeps its own copy of the mode so the heading and buttons switch back
  // to "Add" right after a successful update, even if the parent keeps passing "edit".
  const [currentMode, setCurrentMode] = useState<"add" | "edit">(mode);
  const isEdit = currentMode === "edit";

  // After a successful update, remembers which employee was just saved so the form
  // ignores the parent's stale "edit" props (mode / refetched defaultValues) for that
  // same employee. Cleared as soon as the parent goes back to add mode or picks another employee.
  const savedEmployeeRef = useRef<string | null>(null);

  // Load services dynamically
  useEffect(() => {
    let cancelled = false;

    const fetchServices = async () => {
      setServicesLoading(true);
      try {
        const res = await apiCallWithToken({
          url: "/master-services",
          method: "GET",
        });

        if (!cancelled && res?.success) {
          setServices(Array.isArray(res.data) ? res.data : []);
        }
      } catch (error: any) {
        if (!cancelled) toast.error(getFirstErrorMessage(error));
      } finally {
        if (!cancelled) setServicesLoading(false);
      }
    };

    fetchServices();

    return () => {
      cancelled = true;
    };
  }, []);

  // Schema
  const schema = useMemo(() => createSchema(currentMode), [currentMode]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<FormData, any, FormData>({
    resolver: zodResolver(schema),
    defaultValues: normalizeValues(defaultValues),
  });

  const userName = watch("userName");
  const debouncedUserName = useDebounce(userName, 500);

  const checkUserNameAvailability = async (name: string) => {
    try {
      const res = await apiCallWithToken({
        url: "/validate-username",
        method: "POST",
        data: {
          emp_username: name,
          ...(isEdit ? { emp_id: employeeId } : null),
        },
      });

      if (res.success) {
        clearErrors("userName");
      }
    } catch (error: any) {
      const response = error.response?.data;

      if (response?.message) {
        setError("userName", {
          type: "manual",
          message: response.message,
        });
        return;
      }
      const msg = getFirstErrorMessage(error);
      toast.error(msg);
    }
  };

  useEffect(() => {
    const name = debouncedUserName?.trim();
    if (!name) return;

    // In edit mode, the unchanged username doesn't need a check
    if (isEdit && name === defaultValues?.userName) {
      clearErrors("userName");
      return;
    }

    checkUserNameAvailability(name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedUserName]);

  const onSubmit = async (data: FormData) => {
    try {
      await onSave(data);
      // After a successful save (add or update) go back to a clean "Add Employee" form
      if (isEdit) savedEmployeeRef.current = String(employeeId ?? "none");
      setCurrentMode("add");
      reset(normalizeValues());
      onSaved?.();
    } catch (error: any) {
      const apiErrors = error.response?.data?.errors;
      if (apiErrors) {
        Object.entries(apiErrors).forEach(([field, messages]) => {
          const formField = fieldMap[field];

          if (formField) {
            setError(formField, {
              type: "server",
              message: Array.isArray(messages)
                ? messages[0]
                : (messages as string),
            });
          }
        });
      }
    }
  };

  // Called when validation fails, so a failing hidden field is never silent
  const onInvalid = (errs: Record<string, any>) => {
    console.log("Validation errors:", errs);
    const first = Object.values(errs)[0]?.message as string | undefined;
    toast.error(first || "Please check the form fields");
  };

  // Reset only when the actual content changes, not the object identity
  // (an inline `defaultValues={{...}}` from the parent would otherwise reset on every render)
  const defaultsKey = JSON.stringify(defaultValues ?? {});
  useEffect(() => {
    if (savedEmployeeRef.current !== null) {
      // Parent is still in edit mode for the employee we just saved
      // (e.g. it refetched the list and passed new defaultValues): keep showing "Add".
      if (mode === "edit" && String(employeeId ?? "none") === savedEmployeeRef.current) {
        return;
      }
      savedEmployeeRef.current = null;
    }

    reset(normalizeValues(defaultValues));
    setCurrentMode(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultsKey, mode, employeeId, reset]);

  const role = watch("role");

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <>
      <h2 className={`${styles.title} mb-3`}>
        {isEdit ? "Edit Employee" : "Add Employee"}
      </h2>

      <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate>
        <div className={styles.fieldGroup}>
          {/* Full Name */}
          <div>
            <Label required>FULL NAME</Label>
            <input
              className={inp(!!errors.fullName)}
              placeholder="Kayleen Charco"
              onKeyDown={(e) => {
                if (/^[0-9]$/.test(e.key)) {
                  e.preventDefault();
                }
              }}
              {...register("fullName")}
            />
            <FieldError message={errors.fullName?.message} />
          </div>

          {/* User name */}
          <div>
            <Label required>USER NAME</Label>
            <input
              className={inp(!!errors.userName)}
              placeholder="Kayleen"
              maxLength={15}
              {...register("userName")}
            />
            <FieldError message={errors.userName?.message} />
          </div>

          {/* Phone */}
          <div>
            <Label required>PHONE</Label>
            <input
              className={inp(!!errors.phone)}
              placeholder="4031234567"
              type="tel"
              inputMode="numeric"
              onKeyDown={(e) => {
                const allowedKeys = [
                  "Backspace",
                  "Delete",
                  "Tab",
                  "ArrowLeft",
                  "ArrowRight",
                  "Home",
                  "End",
                ];

                if (allowedKeys.includes(e.key)) return;
                // Allow copy/paste/select-all shortcuts
                if (e.ctrlKey || e.metaKey) return;

                // Allow only digits
                if (!/^\d$/.test(e.key)) {
                  e.preventDefault();
                  return;
                }

                // Prevent more than 10 digits
                if (e.currentTarget.value.length >= 10) {
                  e.preventDefault();
                }
              }}
              {...register("phone")}
            />
            <FieldError message={errors.phone?.message} />
          </div>

          {/* Email */}
          <div>
            <Label required>EMAIL</Label>
            <input
              className={inp(!!errors.email)}
              placeholder="k@happybays.ca"
              type="email"
              {...register("email")}
            />
            <FieldError message={errors.email?.message} />
          </div>

          {/* Password */}
          <div>
            <Label required={!isEdit}>Password</Label>

            <div className={styles.passwordWrapper}>
              <input
                type={showPassword ? "text" : "password"}
                className={inp(!!errors.password)}
                placeholder={
                  isEdit ? "Leave blank to keep current" : "Enter password"
                }
                autoComplete="new-password"
                {...register("password")}
              />

              <button
                type="button"
                className={styles.passwordToggle}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <FieldError message={errors.password?.message} />
          </div>

          {/* Role */}
          <div>
            <Label required>ROLE</Label>
            <div className={styles.roleGroup}>
              {ROLES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  className={styles.roleBtn}
                  style={
                    role === r.value
                      ? {
                          color: r.color,
                          borderColor: r.color,
                        }
                      : undefined
                  }
                  onClick={() =>
                    setValue("role", r.value, { shouldValidate: true })
                  }
                >
                  {r.label}
                </button>
              ))}
            </div>
            <FieldError message={errors.role?.message} />
            <p className={styles.contractorHintSub}>{ROLE_HINTS[role]}</p>
          </div>

          {/* Assigned Service — only for Contractor */}
          {role === "C" && (
            <div>
              <Label required>ASSIGNED SERVICE</Label>
              <select
                className={inp(!!errors.assignedService)}
                disabled={servicesLoading}
                {...register("assignedService")}
              >
                <option value="">
                  {servicesLoading ? "Loading services…" : "— Select service —"}
                </option>
                {services.map((s) => (
                  <option key={s.service_id} value={String(s.service_id)}>
                    {s.service_name}
                  </option>
                ))}
              </select>

              <FieldError message={errors.assignedService?.message} />

              <p className={styles.contractorHint}>
                Contractor sees only this service's appointments.
              </p>
              <p className={styles.contractorHintSub}>
                View-only. Sees only their assigned service.
              </p>
            </div>
          )}
        </div>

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