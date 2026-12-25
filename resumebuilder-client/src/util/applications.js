/** Today in the user's own time zone, as "2026-12-25". */
export const today = (now = new Date()) =>
  [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");

/** A follow-up date that has come, on a job that is still open. */
export const isDue = (application) =>
  Boolean(application.followUpOn) && application.followUpOn <= today() && !["offer", "closed"].includes(application.status);
