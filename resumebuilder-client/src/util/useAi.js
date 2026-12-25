import { useEffect, useState } from "react";
import axiosInstance from "./axiosConfig";
import { API_PATHS } from "./apiPaths";

export const AI_TIMEOUT_MS = 60000; // the server gives the AI 45 seconds
export const MIN_JOB_CHARS = 50;
export const MAX_JOB_CHARS = 6000;

/** Today's AI allowance and the user's consent. "enabled" is false until the server says the AI is on. */
export const useAi = () => {
  const [allowance, setAllowance] = useState(null);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    let open = true;
    axiosInstance
      .get(API_PATHS.AI.ALLOWANCE)
      .then((res) => open && setAllowance(res.data))
      .catch(() => {}); // the rest of the page works without the AI
    return () => {
      open = false;
    };
  }, []);

  return {
    loaded: allowance !== null,
    enabled: Boolean(allowance?.enabled),
    left: allowance ? Math.max(0, allowance.limit - allowance.used) : 0,
    limit: allowance?.limit || 0,
    setAllowance,
    agreed,
    setAgreed,
  };
};

/** Why this job description can't be sent yet, or "" when it is fine. */
export const jobProblem = (job) =>
  job.length < MIN_JOB_CHARS ? "Paste the full job description first."
    : job.length > MAX_JOB_CHARS ? `The job description is too long for the AI. Shorten it to ${MAX_JOB_CHARS.toLocaleString("en")} characters (now ${job.length.toLocaleString("en")}).`
      : "";
