// The access token lives only in memory (a normal variable), never in localStorage,
// so a malicious script injected into the page can't read it from storage.
// After a page reload we get a new one from the httpOnly refresh cookie.

let accessToken = null;

export const getAccessToken = () => accessToken;

export const setAccessToken = (token) => {
  accessToken = token || null;
};

export const clearAccessToken = () => {
  accessToken = null;
};
