import axios, { type Method } from "axios";
import { toast } from "sonner";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;
const X_API_KEY = import.meta.env.VITE_X_API_KEY;

export type ApiProps = {
  url: string;
  method?: Method;
  data?: unknown;
  params?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

const api_url_version = "/api/v1";

const api = axios.create({
  baseURL: BASE_URL + api_url_version,
  headers: {
    "x-api-key": X_API_KEY,
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // console.log("Error response", error);
    const requestUrl = error.config?.url;
    if (error.response?.status === 401 && requestUrl !== "/login") {
      // Clear auth data
      localStorage.removeItem("auth_token");
      localStorage.removeItem("auth_user");

      const message =
        error.response?.data?.message || "Your session has expired.";

      toast.warning(message);

      // Redirect to login
      setTimeout(() => {
        window.location.href = "/admin/login";
      }, 1000);
    }

    return Promise.reject(error);
  },
);

export const apiCallWithToken = async ({
  url,
  method = "GET",
  data,
  params,
  headers = {},
  signal,
}: ApiProps) => {
  const token = localStorage.getItem("auth_token");
  const isFormData = data instanceof FormData;

  const response = await api.request({
    url,
    method,
    data,
    params,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      Authorization: `Bearer ${token}`,
      ...headers,
    },
    signal: signal,
  });

  return response.data || response;
};

export const apiCallWithoutToken = async ({
  url,
  method = "GET",
  data,
  params,
  headers = {},
}: ApiProps) => {
  const isFormData = data instanceof FormData;

  const response = await api.request({
    url,
    method,
    data,
    params,

    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
  });

  return response.data;
};
