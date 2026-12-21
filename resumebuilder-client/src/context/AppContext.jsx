import { createContext, useCallback, useContext, useEffect, useState } from "react";
import axiosInstance, { refreshSession, setSessionExpiredHandler } from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { clearAccessToken, setAccessToken } from "../util/tokenStore";
import { wakeServer } from "../util/wakeServer";

const AppContext = createContext(null);

export const AppContextProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [serverWaking, setServerWaking] = useState(false);

  // On page load: make sure the server is awake, then restore the session from the httpOnly refresh cookie
  useEffect(() => {
    wakeServer(() => setServerWaking(true))
      .then(() => setServerWaking(false))
      .then(() => refreshSession())
      .then((data) => setUser(stripToken(data)))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // If a refresh fails later (session expired / revoked), drop the user
  useEffect(() => {
    setSessionExpiredHandler(() => setUser(null));
  }, []);

  const setUserAfterLogin = useCallback((data) => {
    setAccessToken(data.token);
    setUser(stripToken(data));
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await axiosInstance.get(API_PATHS.AUTH.PROFILE);
    setUser(res.data);
    return res.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await axiosInstance.post(API_PATHS.AUTH.LOGOUT);
    } catch {
      // even if the server call fails, forget the session locally
    }
    clearAccessToken();
    setUser(null);
  }, []);

  const clearUser = useCallback(() => {
    clearAccessToken();
    setUser(null);
  }, []);

  return (
    <AppContext.Provider value={{ user, loading, setUserAfterLogin, refreshUser, logout, clearUser }}>
      {serverWaking && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,34rem)] rounded-2xl bg-ink text-white text-center text-[14px] font-semibold px-5 py-3 shadow-[0_20px_40px_-20px_rgba(20,33,61,0.7)] flex items-center justify-center gap-3">
          <span className="size-2 shrink-0 rounded-full bg-highlight animate-pulse" aria-hidden="true" />
          Starting the server. On the free plan this takes up to a minute after a quiet spell.
        </div>
      )}
      {children}
    </AppContext.Provider>
  );
};

const stripToken = (data) => {
  if (!data) return null;
  const { token, expiresIn, ...rest } = data;
  return rest;
};

export const useAppContext = () => useContext(AppContext);
