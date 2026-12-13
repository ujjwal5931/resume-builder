import axios from "axios";
import { BASE_URL, API_PATHS } from "./apiPaths";
import { clearAccessToken, getAccessToken, setAccessToken } from "./tokenStore";

const axiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 20000, // uploads and emails pass a longer timeout themselves
  withCredentials: true, // send the httpOnly refresh cookie to /api/auth/*
});

// Attach the short-lived access token to every request
axiosInstance.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// One shared refresh call, even if many requests fail at the same moment
let refreshPromise = null;

export const refreshSession = () => {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${BASE_URL}${API_PATHS.AUTH.REFRESH}`, null, { withCredentials: true })
      .then((res) => {
        setAccessToken(res.data.token);
        return res.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

// Requests where a 401 means "wrong credentials", not "token expired"
const NO_RETRY = [
  API_PATHS.AUTH.LOGIN,
  API_PATHS.AUTH.REFRESH,
  API_PATHS.AUTH.LOGOUT,
  API_PATHS.AUTH.REGISTER,
];

let onSessionExpired = () => {};
export const setSessionExpiredHandler = (fn) => {
  onSessionExpired = fn;
};

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || "";

    // A 401 from /api/payment means Razorpay rejected the server's keys, not that the login expired
    const isPaymentCall = url.includes("/api/payment/");

    if (status === 401 && !original._retried && !isPaymentCall && !NO_RETRY.some((p) => url.includes(p))) {
      original._retried = true;
      try {
        await refreshSession();
        original.headers.Authorization = `Bearer ${getAccessToken()}`;
        return axiosInstance(original);
      } catch {
        clearAccessToken();
        onSessionExpired();
      }
    }
    return Promise.reject(error);
  }
);

export default axiosInstance;
