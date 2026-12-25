import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.jsx";
import { AppContextProvider } from "./context/AppContext.jsx";

// After a new version goes live, a tab that is still open asks for page files that are gone: load it again, once
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("rb-reloaded") || 0);
  if (Date.now() - last < 60000) return;
  event.preventDefault();
  sessionStorage.setItem("rb-reloaded", String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AppContextProvider>
        <App />
      </AppContextProvider>
    </BrowserRouter>
  </StrictMode>
);
