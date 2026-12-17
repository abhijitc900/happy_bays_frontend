import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Mail, Lock } from "lucide-react";

import "./auth.css";
import logo from "../../assets/images/logo.png";
import carImage from "../../assets/images/login-bg.jpg";
import { toast } from "sonner";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

const loginSchema = z.object({
  // email: z
  //   .string()
  //   .trim()
  //   .min(1, "Email is required")
  //   .email("Enter a valid email address"),

  login: z.string().trim().min(1, "Email or username is required"),

  password: z
    .string()
    .min(1, "Password is required")
    .min(6, "Password must be at least 6 characters"),
});

type LoginFormData = z.infer<typeof loginSchema>;
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

export default function LoginPage() {
  const { login } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);

  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    mode: "onBlur",
    defaultValues: {
      login: "",
      password: "",
    },
  });

  const isSafari =
    typeof navigator !== "undefined" &&
    /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

  const onSubmit = async (data: LoginFormData) => {
    if (!token) {
      toast.error("Please complete security verification.");
      return;
    }
    try {
      setLoading(true);
      setServerError("");

      await login(data.login.trim(), data.password, token);
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Invalid email or password";

      setServerError(message);
      toast.error(message);

      
      setToken("");
      if (widgetId.current !== null) {
        window.turnstile?.reset(widgetId.current);
      }
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    let cancelled = false;

    const renderWidget = () => {
      if (cancelled || !window.turnstile || !containerRef.current) return;

      widgetId.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        action: "login",
        size: "flexible",
        callback: (newToken: string) => setToken(newToken),
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
    };

    const checkScript = () => {
      if (window.turnstile) {
        renderWidget();
      } else {
        console.log("A: waiting for Turnstile");
        setTimeout(checkScript, 200);
      }
    };

    checkScript();

    return () => {
      cancelled = true;
      if (widgetId.current !== null) {
        window.turnstile?.remove(widgetId.current);
        widgetId.current = null;
      }
    };
  }, []);
  // useEffect(() => {
  //   let timer: number | undefined;

  //   const renderWidget = () => {
  //     if (!window.turnstile) {
  //       console.log("B: waiting for Turnstile");
  //       timer = window.setTimeout(renderWidget, 200);
  //       return;
  //     }
  //     if (!containerRef.current) return;

  //     widgetId.current = window.turnstile.render(containerRef.current, {
  //       sitekey: SITE_KEY,
  //       action: "login",
  //       size: "flexible",
  //       callback: (newToken: string) => setToken(newToken),
  //       "expired-callback": () => setToken(""),
  //       "error-callback": () => setToken(""),
  //     });
  //   };

  //   renderWidget();

  //   return () => {
  //     window.clearTimeout(timer);
  //     if (widgetId.current !== null) {
  //       window.turnstile?.remove(widgetId.current);
  //       widgetId.current = null;
  //     }
  //   };
  // }, []);

  return (
    <div className="login-section position-relative min-vh-100 max-vh-100 d-flex flex-wrap flex-sm-nowrap justify-content-center p-0">
      <div className="login-img position-fixed top-0 bottom-0 start-0 end-0 w-100 h-100">
        <img
          className="w-100 h-100 object-fit-cover"
          src={carImage}
          alt="Happy Bays login background"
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
                <p>Sign in to access your personalized AI workspace.</p>
              </div>

              <div className="w-100 login-bx d-flex align-items-center overflow-hidden">
                <div className="w-100" aria-label="Admin login">
                  <img
                    className="brand-logo"
                    src={logo}
                    alt="Happy Bays Car Wash & Detail Centre"
                  />

                  <h2>Welcome Back</h2>
                  <p>Sign in to continue to your account.</p>

                  <form
                    onSubmit={handleSubmit(onSubmit)}
                    className="login-form"
                  >
                    <div className="form-group">
                      <label htmlFor="email">Email/Username</label>

                      <div
                        className={`input-groups ${
                          errors.login ? "input-error" : ""
                        }`}
                      >
                        <span className="login-icon">
                          <Mail />
                        </span>

                        <input
                          id="login"
                          className="form-control"
                          type="text"
                          placeholder="Enter your email/username"
                          autoComplete="username"
                          {...register("login")}
                        />
                      </div>

                      {errors.login?.message && (
                        <span className="field-error">
                          {errors.login.message}
                        </span>
                      )}
                    </div>

                    <div className="form-group">
                      <label htmlFor="password">Password</label>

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
                          className={`form-control ${isSafari && !showPassword ? "password-mask" : ""}`}
                          type={isSafari || showPassword ? "text" : "password"}
                          placeholder="Enter your password"
                          autoComplete="current-password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          {...register("password")}
                        />

                        <button
                          type="button"
                          className="password-eye-btn"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={
                            showPassword ? "Hide password" : "Show password"
                          }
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
                    <div ref={containerRef} className="mb-3" />

                    {serverError && (
                      <p className="login-server-error">{serverError}</p>
                    )}

                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <div className="form-check">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="rememberMe"
                        />

                        <label
                          className="form-check-label text-white"
                          htmlFor="rememberMe"
                        >
                          Remember me
                        </label>
                      </div>

                      <Link
                        to="/forgot-password"
                        className="text-decoration-none text-white"
                      >
                        Forgot Password?
                      </Link>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !token}
                      className="theme-btn w-100"
                    >
                      {loading ? "SIGNING IN..." : "SIGN IN"}
                    </button>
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
