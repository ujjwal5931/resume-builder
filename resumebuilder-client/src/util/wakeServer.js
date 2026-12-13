import axios from "axios";
import { API_PATHS } from "./apiPaths";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "";
const GIVE_UP_AFTER_MS = 120000;

let waking = null;

/**
 * Free hosting puts the server to sleep when nobody uses it, and it takes up to a minute to start again.
 * Ping the health check until it answers. onSlow() runs once if the first answer takes more than 2 seconds,
 * so the page can say what's happening. Every caller shares the same wait.
 */
export const wakeServer = (onSlow) => {
  if (waking) return waking;
  waking = (async () => {
    const started = Date.now();
    const slowTimer = setTimeout(() => onSlow && onSlow(), 2000);
    try {
      while (Date.now() - started < GIVE_UP_AFTER_MS) {
        try {
          await axios.get(BASE_URL + API_PATHS.PUBLIC.HEALTH, { timeout: 15000 });
          return true;
        } catch (err) {
          // Any real answer under 500 means the server is up; 502/503/504 means it is still starting
          if (err.response && err.response.status < 500) return true;
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
      return false;
    } finally {
      clearTimeout(slowTimer);
    }
  })();
  return waking;
};
