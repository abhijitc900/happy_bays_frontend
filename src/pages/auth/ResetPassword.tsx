import { useEffect, useMemo, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChevronLeft, Eye, EyeOff, Lock, Save } from "lucide-react";
import { toast } from "sonner";

import { apiCallWithToken } from "../../axios/apiCall";
import { getFirstErrorMessage } from "../../utils/helper";

import "./auth.css";
import logo from "../../assets/images/logo.png";
import carImage from "../../assets/images/login-bg.jpg";

const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(1, "New password is required")
      .min(6, "Password must be at least 6 characters")
      .max(64, "Password cannot exceed 64 characters"),

    password_confirmation: z.string().min(1, "Confirm password is required"),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.password_confirmation) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password_confirmation"],
        message: "Confirm password does not match",
      });
    }
  });

type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();

  const token = useMemo(() => {
    return (
      params.token ||
      searchParams.get("token") ||
      searchParams.get("reset_token") ||
      ""
    );
  }, [params.token, searchParams]);

  const [checkingToken, setCheckingToken] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [loading, setLoading] = useState(false);

  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onTouched",
    defaultValues: {
      password: "",
      password_confirmation: "",
    },
  });

  const password = watch("password");

  const passwordRules = [
    {
      label: "At least 6 characters",
      valid: password.length >= 6,
    },
    {
      label: "Password and confirmation must match",
      valid:
        Boolean(watch("password_confirmation")) &&
        password === watch("password_confirmation"),
    },
  ];

  useEffect(() => {
    const validateToken = async () => {
      if (!token) {
        toast.error("Reset password link is invalid or missing token");

        navigate("/login", {
          replace: true,
          state: {
            message: "Reset password link is invalid or missing token.",
          },
        });

        return;
      }

      try {
        setCheckingToken(true);

        const res = await apiCallWithToken({
          url: "/validate-reset-token",
          method: "POST",
          data: {
            token,
          },
        });

        const isValid =
          res?.success === true ||
          res?.data === true ||
          res?.data?.valid === true ||
          res?.data?.is_valid === true;

        if (!isValid) {
          const message =
            res?.message ||
            "Your reset password link is invalid or has expired.";

          toast.error(message);

          navigate("/login", {
            replace: true,
            state: {
              message,
            },
          });

          return;
        }

        setTokenValid(true);
      } catch (error: any) {
        console.error("Token validation failed", error);

        const message =
          getFirstErrorMessage(error) ||
          "Your reset password link is invalid or has expired.";

        toast.error(message);

        navigate("/login", {
          replace: true,
          state: {
            message,
          },
        });
      } finally {
        setCheckingToken(false);
      }
    };

    validateToken();
  }, [token, navigate]);

  const onSubmit = async (data: ResetPasswordFormData) => {
    if (!token) {
      toast.error("Reset token is missing");
      return;
    }

    const payload = {
      token,
      password: data.password,
      password_confirmation: data.password_confirmation,
    };

    try {
      setLoading(true);
      setServerError("");

      const res = await apiCallWithToken({
        url: "/reset-password",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        const message = res.message || "Failed to reset password";
        setServerError(message);
        toast.error(message);
        return;
      }

      const message = res.message || "Password reset successfully";

      toast.success(message);

      reset({
        password: "",
        password_confirmation: "",
      });

      navigate("/login", {
        replace: true,
        state: {
          message:
            "Password reset successfully. Please login with your new password.",
        },
      });
    } catch (error: any) {
      console.error("Reset password failed", error);

      const message =
        getFirstErrorMessage(error) ||
        "Something went wrong while resetting password";

      setServerError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  if (checkingToken) {
    return (
      <div className="login-section position-relative min-vh-100 max-vh-100 d-flex flex-wrap flex-sm-nowrap justify-content-center p-0">
        <div className="login-img position-fixed top-0 bottom-0 start-0 end-0 w-100 h-100">
          <img
            className="w-100 h-100 object-fit-cover"
            src={carImage}
            alt="Happy Bays reset password background"
          />
        </div>

        <div className="login-left-bx position-absolute top-0 bottom-0 d-flex align-items-center start-0 end-0">
          <div className="m-auto w-100 p-2 p-md-5">
            <div className="container container-xxl">
              <div className="d-flex justify-content-end">
                <div className="w-100 login-bx d-flex align-items-center overflow-hidden">
                  <div className="w-100 text-center">
                    <img
                      className="brand-logo"
                      src={logo}
                      alt="Happy Bays Car Wash & Detail Centre"
                    />

                    <h2>Checking Link</h2>
                    <p>
                      Please wait while we validate your reset password link.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!tokenValid) {
    return null;
  }

  return (
    <div className="login-section position-relative min-vh-100 max-vh-100 d-flex flex-wrap flex-sm-nowrap justify-content-center p-0">
      <div className="login-img position-fixed top-0 bottom-0 start-0 end-0 w-100 h-100">
        <img
          className="w-100 h-100 object-fit-cover"
          src={carImage}
          alt="Happy Bays reset password background"
        />
      </div>

      <div className="login-left-bx position-absolute top-0 bottom-0 d-flex align-items-center start-0 end-0">
        <div className="m-auto w-100 p-2 p-md-5">
          <div className="container container-xxl">
            <div className="d-flex align-items-center flex-column flex-md-row gap-1 gap-md-4">
              <div className="w-100 align-self-end text-center text-md-start">
                <h1 className="font-bold text-white">
                  Happy <span>BAYS</span>
                </h1>
                <p>Create a new password and secure your account.</p>
              </div>

              <div className="w-100 login-bx d-flex align-items-center overflow-hidden">
                <div className="w-100" aria-label="Reset password">
                  <img
                    className="brand-logo"
                    src={logo}
                    alt="Happy Bays Car Wash & Detail Centre"
                  />

                  <h2>Create New Password</h2>
                  <p>Enter and confirm your new password below.</p>

                  <form
                    onSubmit={handleSubmit(onSubmit)}
                    className="login-form"
                  >
                    <div className="form-group">
                      <label htmlFor="password">New Password</label>

                      <div
                        className={`input-groups ${
                          errors.password ? "input-error" : ""
                        }`}
                      >
                        <span className="login-icon">
                          <Lock />
                        </span>

                        <input
                          id="password"
                          className="form-control"
                          type={showPassword ? "text" : "password"}
                          placeholder="Enter new password"
                          autoComplete="new-password"
                          {...register("password", {
                            onChange: () => setServerError(""),
                          })}
                        />

                        <button
                          type="button"
                          className="password-eye-btn"
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {showPassword ? <EyeOff /> : <Eye />}
                        </button>
                      </div>

                      {errors.password?.message && (
                        <span className="field-error">
                          {errors.password.message}
                        </span>
                      )}
                    </div>

                    <div className="form-group">
                      <label htmlFor="password_confirmation">
                        Confirm Password
                      </label>

                      <div
                        className={`input-groups ${
                          errors.password_confirmation ? "input-error" : ""
                        }`}
                      >
                        <span className="login-icon">
                          <Lock />
                        </span>

                        <input
                          id="password_confirmation"
                          className="form-control"
                          type={showConfirmPassword ? "text" : "password"}
                          placeholder="Confirm new password"
                          autoComplete="new-password"
                          {...register("password_confirmation", {
                            onChange: () => setServerError(""),
                          })}
                        />

                        <button
                          type="button"
                          className="password-eye-btn"
                          onClick={() =>
                            setShowConfirmPassword((prev) => !prev)
                          }
                        >
                          {showConfirmPassword ? <EyeOff /> : <Eye />}
                        </button>
                      </div>

                      {errors.password_confirmation?.message && (
                        <span className="field-error">
                          {errors.password_confirmation.message}
                        </span>
                      )}
                    </div>

                    <div className="password-rules-auth">
                      {passwordRules.map((rule) => (
                        <div
                          key={rule.label}
                          className={rule.valid ? "valid" : ""}
                        >
                          <span>{rule.valid ? "✓" : "•"}</span>
                          {rule.label}
                        </div>
                      ))}
                    </div>

                    {serverError && (
                      <div className="login-server-error">{serverError}</div>
                    )}

                    <button
                      type="submit"
                      disabled={loading || isSubmitting}
                      className="theme-btn w-100"
                    >
                      <Save size={16} />
                      {loading || isSubmitting ? "Saving..." : "Reset Password"}
                    </button>

                    <div className="back-login-wrap">
                      <Link to="/login" className="back-login-link">
                        <ChevronLeft size={16} />
                        Back to Login
                      </Link>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
