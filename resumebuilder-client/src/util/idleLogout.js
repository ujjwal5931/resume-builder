import toast from "react-hot-toast";

/**
 * Logs people out after some minutes without activity, unless they ticked "Keep me logged in".
 * The server decides the number of minutes; here we watch for activity. The last activity is shared
 * through localStorage (only a time, never a token), so working in one tab keeps the others logged in.
 */
const KEY = "rb-last-activity";
const TOAST_ID = "idle";
const WARN_MS = 60 * 1000; // warn a minute before
const CHECK_MS = 5 * 1000;
const NOTE_MS = 5 * 1000; // store activity at most this often
const RENEW_MS = 5 * 60 * 1000; // the server expects an active login to renew this often
const ACTIVITY = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];

let memory = null; // used when localStorage is blocked

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || memory;
  } catch {
    return memory;
  }
};

const note = (minutes) => {
  memory = { at: Date.now(), minutes };
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // storage is blocked: this tab still works on its own
  }
};

export const forgetActivity = () => {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing stored
  }
};

/** Was the site left alone for too long, for example while it was closed? */
export const wasIdleTooLong = () => {
  const last = read();
  return Boolean(last?.at && last.minutes) && Date.now() - last.at >= last.minutes * 60 * 1000;
};

/** Stays on screen until the person is back and does something. */
export const showLoggedOutMessage = () => {
  toast("You were logged out because there was no activity.", { id: TOAST_ID, duration: Infinity });
  const hide = () => {
    toast.dismiss(TOAST_ID);
    window.removeEventListener("pointerdown", hide);
    window.removeEventListener("keydown", hide);
  };
  window.addEventListener("pointerdown", hide);
  window.addEventListener("keydown", hide);
};

/** Starts watching. onIdle runs once; renew keeps the login alive on the server. Returns a stop function. */
export const watchIdle = ({ minutes, onIdle, renew }) => {
  const limit = minutes * 60 * 1000;
  let done = false;
  let warned = false;
  let lastNote = Date.now();
  let lastRenew = Date.now();
  note(minutes);

  const check = () => {
    if (done) return;
    const idle = Date.now() - (read()?.at ?? lastNote);
    if (idle >= limit) {
      done = true;
      onIdle();
    } else if (idle >= limit - WARN_MS) {
      if (!warned) toast("You'll be logged out in a minute. Move the mouse or press a key to stay.", { id: TOAST_ID, duration: Infinity });
      warned = true;
    } else if (warned) {
      warned = false;
      toast.dismiss(TOAST_ID);
    }
  };

  const onActivity = () => {
    check(); // coming back after the limit (a laptop that slept) doesn't count as staying active
    if (done) return;
    const now = Date.now();
    if (warned || now - lastNote >= NOTE_MS) {
      lastNote = now;
      note(minutes);
      check();
    }
    if (now - lastRenew >= RENEW_MS) {
      lastRenew = now;
      renew();
    }
  };

  const timer = setInterval(check, CHECK_MS);
  ACTIVITY.forEach((type) => window.addEventListener(type, onActivity, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", check);

  return () => {
    done = true;
    clearInterval(timer);
    ACTIVITY.forEach((type) => window.removeEventListener(type, onActivity, { capture: true }));
    document.removeEventListener("visibilitychange", check);
    if (warned) toast.dismiss(TOAST_ID);
  };
};
