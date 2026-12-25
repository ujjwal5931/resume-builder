// Empty = same origin; Vite's dev proxy forwards /api to the backend (see vite.config.js)
export const BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

export const API_PATHS = {
  AUTH: {
    REGISTER: "/api/auth/register",
    LOGIN: "/api/auth/login",
    REFRESH: "/api/auth/refresh",
    LOGOUT: "/api/auth/logout",
    LOGOUT_ALL: "/api/auth/logout-all",
    VERIFY_EMAIL: "/api/auth/verify-email",
    RESEND_VERIFICATION: "/api/auth/resend-verification",
    FORGOT_PASSWORD: "/api/auth/forgot-password",
    RESET_PASSWORD: "/api/auth/reset-password",
    CHANGE_PASSWORD: "/api/auth/password",
    UPLOAD_IMAGE: "/api/auth/upload-image",
    PROFILE: "/api/auth/profile",
    ACCOUNT: "/api/auth/account",
  },
  RESUME: {
    CREATE: "/api/resumes",
    GET_ALL: "/api/resumes",
    GET_BY_ID: (id) => `/api/resumes/${id}`,
    UPDATE: (id) => `/api/resumes/${id}`,
    DUPLICATE: (id) => `/api/resumes/${id}/duplicate`,
    SHARE: (id) => `/api/resumes/${id}/share`,
    UPLOAD_IMAGES: (id) => `/api/resumes/${id}/upload-images`,
    DELETE: (id) => `/api/resumes/${id}`,
    VERSIONS: (id) => `/api/resumes/${id}/versions`,
    WORD: (id) => `/api/resumes/${id}/word`,
    RESTORE: (id, versionId) => `/api/resumes/${id}/versions/${versionId}/restore`,
  },
  PUBLIC: {
    HEALTH: "/api/public/health",
    RESUME: (shareId) => `/api/public/resumes/${shareId}`,
    PORTFOLIO: (address) => `/api/public/portfolios/${encodeURIComponent(address)}`,
  },
  PORTFOLIO: "/api/portfolio",
  TEMPLATES: {
    GET_ALL: "/api/templates",
  },
  PAYMENT: {
    CREATE_ORDER: "/api/payment/create-order",
    VERIFY: "/api/payment/verify",
    HISTORY: "/api/payment/history",
  },
  AI: {
    ALLOWANCE: "/api/ai/allowance",
    JOB_MATCH: "/api/ai/job-match",
    IMPORT: "/api/ai/import",
    IMPROVE: "/api/ai/improve",
    COVER_LETTER: "/api/ai/cover-letter",
    INTERVIEWS: "/api/ai/interviews",
    INTERVIEW: (id) => `/api/ai/interviews/${id}`,
    ANSWER: (id, index) => `/api/ai/interviews/${id}/answers/${index}`,
  },
  LETTERS: {
    ALL: "/api/cover-letters",
    ONE: (id) => `/api/cover-letters/${id}`,
  },
  APPLICATIONS: {
    ALL: "/api/applications",
    ONE: (id) => `/api/applications/${id}`,
  },
  EMAIL: {
    SEND_RESUME: "/api/email/send-resume",
  },
};
