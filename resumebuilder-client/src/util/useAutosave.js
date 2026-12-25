import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import axiosInstance from "./axiosConfig";
import { API_PATHS } from "./apiPaths";
import { getErrorMessage } from "./helper";

const AUTOSAVE_MS = 1200;

// Saves that are still running after their editor was closed: resumeId -> promise
const pendingSaves = new Map();

// The editor that is open right now: a function that saves what is left
const openEditors = new Set();

/** Saves unsaved edits before an automatic logout. */
export const saveOpenEditors = () => Promise.all([...openEditors].map((save) => save()));

/** Resolves when saves started by a closed editor are done, so nobody loads an old copy. */
export const waitForPendingSaves = (resumeId) =>
  Promise.all(resumeId ? [pendingSaves.get(resumeId)] : [...pendingSaves.values()]);

/**
 * Keeps the resume being edited and saves it a moment after typing stops.
 *
 * Every edit gets a number. The resume counts as saved only when the number that was sent is still
 * the newest one, so an edit made during a save is never forgotten. Saves run one at a time.
 *
 * Cover letters use it too, with their own path.
 */
export const useAutosave = (resumeId, pathOf = API_PATHS.RESUME.UPDATE) => {
  const [resume, setResume] = useState(null);
  const [saveState, setSaveState] = useState({ status: "saved", at: null, error: null });

  const latest = useRef(null); // the resume on screen, including edits React has not drawn yet
  const editNumber = useRef(0);
  const savedNumber = useRef(0);
  const timer = useRef(null);
  const running = useRef(null);
  const open = useRef(true);

  const isDirty = () => editNumber.current !== savedNumber.current;

  /** Change what is on screen without saving it (data that came from the server). */
  const patch = useCallback((updater) => {
    latest.current = updater(latest.current);
    setResume(latest.current);
  }, []);

  const load = useCallback((data) => {
    editNumber.current = 0;
    savedNumber.current = 0;
    patch(() => data);
    setSaveState({ status: "saved", at: data.updatedAt, error: null });
  }, [patch]);

  /** Saves until nothing newer is waiting. Resolves to false if a save failed. */
  const saveNow = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    if (running.current) return running.current;

    const run = async () => {
      // When the timer is set the user is still typing, and the timer will start the next save
      while (isDirty() && !timer.current) {
        const sending = editNumber.current;
        if (open.current) setSaveState((s) => ({ ...s, status: "saving", error: null }));
        try {
          const res = await axiosInstance.put(pathOf(resumeId), latest.current);
          savedNumber.current = sending;
          if (open.current) {
            patch((current) => ({ ...current, updatedAt: res.data.updatedAt }));
            setSaveState({ status: isDirty() ? "unsaved" : "saved", at: res.data.updatedAt, error: null });
          }
        } catch (err) {
          const message = getErrorMessage(err, "Couldn't save");
          if (open.current) setSaveState((s) => ({ ...s, status: "error", error: message }));
          else toast.error("Your last change couldn't be saved.");
          return false;
        }
      }
      return true;
    };
    running.current = run().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [resumeId, pathOf, patch]);

  /** An edit by the user: show it now, save it soon. */
  const change = useCallback((updater) => {
    editNumber.current += 1;
    patch(updater);
    setSaveState((s) => (s.status === "saving" ? s : { ...s, status: "unsaved" }));
    clearTimeout(timer.current);
    timer.current = setTimeout(saveNow, AUTOSAVE_MS);
  }, [patch, saveNow]);

  // Leaving the editor (another page of the app): save what is left straight away
  useEffect(() => {
    open.current = true;
    openEditors.add(saveNow);
    return () => {
      open.current = false;
      openEditors.delete(saveNow);
      if (!isDirty()) {
        clearTimeout(timer.current);
        return;
      }
      const saving = saveNow().finally(() => {
        if (pendingSaves.get(resumeId) === saving) pendingSaves.delete(resumeId);
      });
      pendingSaves.set(resumeId, saving);
    };
  }, [resumeId, saveNow]);

  // Closing or hiding the tab: start the save, and warn while something is unsaved
  useEffect(() => {
    const warn = (e) => {
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const onHide = () => {
      if (document.visibilityState === "hidden" && isDirty()) saveNow();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [saveNow]);

  return { resume, saveState, load, change, patch, saveNow };
};
