import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ChevronLeft, Mail, Send } from "lucide-react";
import { toast } from "sonner";

import { apiCallWithToken } from "../../axios/apiCall";
import "./auth.css";
import logo from "../../assets/images/logo.png";
import carImage from "../../assets/images/login-bg.jpg";
import { getFirstErrorMessage } from "../../utils/helper";

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email address"),
});

type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [serverMessage, setServerMessage] = useState("");
  const [serverError, setServerError] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onTouched",
    defaultValues: {
      email: "",
    },
  });

  const onSubmit = async (data: ForgotPasswordFormData) => {
    const payload = {
      email: data.email.trim(),
    };

    try {
      setLoading(true);
      setServerMessage("");
      setServerError("");

      const res = await apiCallWithToken({
        url: "/forgot-password",
        method: "POST",
        data: payload,
      });

      if (!res.success) {
        setServerError(res.message || "Failed to send reset password link");
        toast.error(res.message || "Failed to send reset password link");
        return;
      }

      const message =
        res.message ||
        "Password reset instructions have been sent to your email address.";

      setServerMessage(message);
      toast.success(message);
      reset({ email: "" });
    } catch (error: any) {
      console.error("Forgot password failed", error);

      const msg =
        getFirstErrorMessage(error) ||
        "Something went wrong while sending reset password link";

      setServerError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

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
                <p>Reset your password securely and regain account access.</p>
              </div>

              <div className="w-100 login-bx d-flex align-items-center overflow-hidden">
                <div className="w-100" aria-label="Forgot password">
                  <img
                    className="brand-logo"
                    src={logo}
                    alt="Happy Bays Car Wash & Detail Centre"
                  />

                  <h2>Reset Password</h2>
                  <p>
                    Enter your registered email address and we’ll send you reset
                    instructions.
                  </p>

                  <form
                    onSubmit={handleSubmit(onSubmit)}
                    className="login-form"
                  >
                    <div className="form-group">
                      <label htmlFor="email">Email</label>

                      <div
                        className={`input-groups ${
                          errors.email ? "input-error" : ""
                        }`}
                      >
                        <span className="login-icon">
                          <Mail />
                        </span>

                        <input
                          id="email"
                          className="form-control"
                          type="email"
                          placeholder="Enter your email"
                          autoComplete="email"
                          {...register("email", {
                            onChange: () => {
                              setServerError("");
                              setServerMessage("");
                            },
                          })}
                        />
                      </div>

                      {errors.email?.message && (
                        <span className="field-error">
                          {errors.email.message}
                        </span>
                      )}
                    </div>

                    {serverError && (
                      <div className="login-server-error">{serverError}</div>
                    )}

                    {serverMessage && (
                      <div className="login-server-success">
                        {serverMessage}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="theme-btn w-100"
                    >
                      <Send size={16} />
                      {loading ? "Sending..." : "Send Reset Link"}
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
