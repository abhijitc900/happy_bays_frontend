import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChevronLeft, Mail, Phone, Save, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { apiCallWithToken } from "../../axios/apiCall";
import PageLoader from "../../components/loader/PageLoader";
import { getFirstErrorMessage } from "../../utils/helper";
import styles from "./updateProfile.module.css";
import { useAuth } from "../../hooks/useAuth";

const schema = z.object({
  emp_fname: z
    .string()
    .trim()
    .min(2, "First name is required")
    .regex(/^[A-Za-z\s]+$/, "Only letters are allowed"),

  emp_lname: z
    .string()
    .trim()
    .min(2, "Last name is required")
    .regex(/^[A-Za-z\s]+$/, "Only letters are allowed"),

  emp_phoneno: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number")
    .max(15, "Phone number cannot exceed 15 digits")
    .regex(/^\d+$/, "Only numbers are allowed"),

  emp_emailid: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email"),

  emp_status: z.number().optional(),
});

type ProfileFormData = z.infer<typeof schema>;

export default function UpdateProfile() {
  const { updateUserDetails } = useAuth()
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      emp_fname: "",
      emp_lname: "",
      emp_phoneno: "",
      emp_emailid: "",
      emp_status: 1,
    },
  });

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  const fetchProfile = async () => {
    setLoading(true);

    try {
      const res = await apiCallWithToken({
        url: "/profile",
      });

      if (!res.success) {
        toast.error(res.message || "Failed to fetch profile details");
        return;
      }

      const profile = res.data?.data || res.data || {};

      reset({
        emp_fname: profile.emp_fname || "",
        emp_lname: profile.emp_lname || "",
        emp_phoneno: profile.emp_phoneno || "",
        emp_emailid: profile.emp_emailid || "",
        emp_status: profile.emp_status ?? 1,
      });
    } catch (error: any) {
      console.error("Failed to fetch profile", error);
      toast.error("Something went wrong while fetching profile");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const onSubmit = async (data: ProfileFormData) => {
    const payload = {
      emp_fname: data.emp_fname.trim(),
      emp_lname: data.emp_lname.trim(),
      emp_phoneno: data.emp_phoneno.trim(),
      emp_emailid: data.emp_emailid.trim(),
      emp_status: data.emp_status ?? 1,
    };

    try {
      setSaving(true);

      const res = await apiCallWithToken({
        url: "/profile",
        method: "PUT",
        data: payload,
      });

      if (!res.success) {
        toast.error(res.message || "Failed to update profile");
        return;
      }

      updateUserDetails(res.data)
      toast.success(res.message || "Profile updated successfully");
      fetchProfile();
    } catch (error: any) {
      console.error("Failed to update profile", error);
      const msg = getFirstErrorMessage(error);
      toast.error(msg || "Something went wrong while updating profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.page}>
      <PageLoader loading={loading || saving} />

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
            <h1>Update Profile</h1>
            <p>Manage your personal account information</p>
          </div>
        </div>
      </div>
      <div className={styles.contentArea}>
        <form className={styles.profileCard} onSubmit={handleSubmit(onSubmit)}>
          <div className={styles.profileTop}>
            <div className={styles.avatar}>
              <UserRound size={34} />
            </div>

            <div>
              <h3>Profile Information</h3>
              <p>Update your name, phone number and email address.</p>
            </div>
          </div>

          <div className={styles.formGrid}>
            <div className={styles.fieldBlock}>
              <label>
                First Name <span>*</span>
              </label>

              <div className={styles.inputWrap}>
                <UserRound size={16} />
                <input
                  className={inp(!!errors.emp_fname)}
                  placeholder="Enter first name"
                  {...register("emp_fname")}
                />
              </div>

              {errors.emp_fname?.message && (
                <p className={styles.errorText}>{errors.emp_fname.message}</p>
              )}
            </div>

            <div className={styles.fieldBlock}>
              <label>
                Last Name <span>*</span>
              </label>

              <div className={styles.inputWrap}>
                <UserRound size={16} />
                <input
                  className={inp(!!errors.emp_lname)}
                  placeholder="Enter last name"
                  {...register("emp_lname")}
                />
              </div>

              {errors.emp_lname?.message && (
                <p className={styles.errorText}>{errors.emp_lname.message}</p>
              )}
            </div>

            <div className={styles.fieldBlock}>
              <label>
                Phone Number <span>*</span>
              </label>

              <div className={styles.inputWrap}>
                <Phone size={16} />
                <input
                  className={inp(!!errors.emp_phoneno)}
                  placeholder="451515112"
                  maxLength={15}
                  {...register("emp_phoneno")}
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

                    if (!/^\d$/.test(e.key)) {
                      e.preventDefault();
                    }
                  }}
                />
              </div>

              {errors.emp_phoneno?.message && (
                <p className={styles.errorText}>{errors.emp_phoneno.message}</p>
              )}
            </div>

            <div className={styles.fieldBlock}>
              <label>
                Email ID <span>*</span>
              </label>

              <div className={styles.inputWrap}>
                <Mail size={16} />
                <input
                  type="email"
                  className={inp(!!errors.emp_emailid)}
                  placeholder="admin@gmail.com"
                  {...register("emp_emailid")}
                />
              </div>

              {errors.emp_emailid?.message && (
                <p className={styles.errorText}>{errors.emp_emailid.message}</p>
              )}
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
              {isSubmitting || saving ? "Updating..." : "Update Profile"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
