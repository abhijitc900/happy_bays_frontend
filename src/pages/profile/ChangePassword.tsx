import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ChevronLeft,
  Eye,
  EyeOff,
  LockKeyhole,
  Save,
  ShieldCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { apiCallWithToken } from "../../axios/apiCall";
import PageLoader from "../../components/loader/PageLoader";
import { getFirstErrorMessage } from "../../utils/helper";
import styles from "./updateProfile.module.css";

const schema = z
  .object({
    current_password: z.string().min(1, "Current password is required"),

    new_password: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(64, "New password cannot exceed 64 characters")
      .regex(/[A-Z]/, "New password must contain at least one uppercase letter")
      .regex(/[a-z]/, "New password must contain at least one lowercase letter")
      .regex(/[0-9]/, "New password must contain at least one number")
      .regex(
        /[^A-Za-z0-9]/,
        "New password must contain at least one special character",
      ),

    new_password_confirmation: z
      .string()
      .min(1, "Confirm password is required"),
  })
  .superRefine((data, ctx) => {
    if (data.current_password === data.new_password) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["new_password"],
        message: "New password must be different from current password",
      });
    }

    if (data.new_password !== data.new_password_confirmation) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["new_password_confirmation"],
        message: "Confirm password does not match",
      });
    }
  });

type ChangePasswordFormData = z.infer<typeof schema>;

export default function ChangePassword() {
  const navigate = useNavigate();

  const [saving, setSaving] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      current_password: "",
      new_password: "",
      new_password_confirmation: "",
    },
  });

  const newPassword = watch("new_password");

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  const passwordRules = [
    {
      label: "At least 8 characters",
      valid: newPassword.length >= 8,
    },
    {
      label: "One uppercase letter",
      valid: /[A-Z]/.test(newPassword),
    },
    {
      label: "One lowercase letter",
      valid: /[a-z]/.test(newPassword),
    },
    {
      label: "One number",
      valid: /[0-9]/.test(newPassword),
    },
    {
      label: "One special character",
      valid: /[^A-Za-z0-9]/.test(newPassword),
    },
  ];

  const onSubmit = async (data: ChangePasswordFormData) => {
    const payload = {
      current_password: data.current_password,
      new_password: data.new_password,
      new_password_confirmation: data.new_password_confirmation,
    };

    try {
      setSaving(true);

      const res = await apiCallWithToken({
        url: "/change-password",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to change password");
        return;
      }

      toast.success(res.message || "Password changed successfully");

      reset({
        current_password: "",
        new_password: "",
        new_password_confirmation: "",
      });
    } catch (error: any) {
      console.error("Failed to change password", error);
      const msg = getFirstErrorMessage(error);
      toast.error(msg || "Something went wrong while changing password");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.page}>
      <PageLoader loading={saving} />

      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <button
            type="button"
            className={styles.backBtn}
            onClick={() => navigate(-1)}
          >
            <ChevronLeft size={18} />
          </button>

          <div>
            <h1>Change Password</h1>
            <p>Update your account password securely</p>
          </div>
        </div>
      </div>
      <div className={styles.contentArea}>
        <form className={styles.profileCard} onSubmit={handleSubmit(onSubmit)}>
          <div className={styles.profileTop}>
            <div className={styles.avatar}>
              <ShieldCheck size={34} />
            </div>

            <div>
              <h3>Password Security</h3>
              <p>Use a strong password to keep your account protected.</p>
            </div>
          </div>

          <div className={styles.formGrid}>
            <div className={styles.fieldBlock}>
              <label>
                Current Password <span>*</span>
              </label>

              <div className={styles.inputWrap}>
                <LockKeyhole size={16} />

                <input
                  type={showCurrentPassword ? "text" : "password"}
                  className={inp(!!errors.current_password)}
                  placeholder="Enter current password"
                  {...register("current_password")}
                />

                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                >
                  {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {errors.current_password?.message && (
                <p className={styles.errorText}>
                  {errors.current_password.message}
                </p>
              )}
            </div>

            <div className={styles.fieldBlock}>
              <label>
                New Password <span>*</span>
              </label>

              <div className={styles.inputWrap}>
                <LockKeyhole size={16} />

                <input
                  type={showNewPassword ? "text" : "password"}
                  className={inp(!!errors.new_password)}
                  placeholder="Enter new password"
                  {...register("new_password")}
                />

                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {errors.new_password?.message && (
                <p className={styles.errorText}>{errors.new_password.message}</p>
              )}
            </div>

            <div className={styles.fieldBlock}>
              <label>
                Confirm New Password <span>*</span>
              </label>

              <div className={styles.inputWrap}>
                <LockKeyhole size={16} />

                <input
                  type={showConfirmPassword ? "text" : "password"}
                  className={inp(!!errors.new_password_confirmation)}
                  placeholder="Confirm new password"
                  {...register("new_password_confirmation")}
                />

                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {errors.new_password_confirmation?.message && (
                <p className={styles.errorText}>
                  {errors.new_password_confirmation.message}
                </p>
              )}
            </div>

            <div className={styles.passwordRulesCard}>
              <h4>Password must include:</h4>

              <ul>
                {passwordRules.map((rule) => (
                  <li
                    key={rule.label}
                    className={rule.valid ? styles.ruleValid : ""}
                  >
                    <span>{rule.valid ? "✓" : "•"}</span>
                    {rule.label}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className={styles.footer}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={() => navigate(-1)}
            >
              Cancel
            </button>

            <button
              type="submit"
              className={styles.saveBtn}
              disabled={isSubmitting || saving}
            >
              <Save size={16} />
              {isSubmitting || saving ? "Updating..." : "Change Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
