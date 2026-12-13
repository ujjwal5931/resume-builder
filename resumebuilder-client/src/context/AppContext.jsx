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
        <div role="status" className="fixed top-0 inset-x-0 z-50 bg-highlighter text-ink text-center text-[15px] font-semibold px-4 py-2">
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
