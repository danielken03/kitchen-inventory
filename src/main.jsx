// ------------------------------------------------------------------
// The starting point. index.html loads this file, and this file puts
// the <App /> inside the <div id="root"> on the page.
// ------------------------------------------------------------------
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, MemoryRouter } from "react-router-dom";
import backend from "@backend";
import App from "./App";
import "./styles.css";

// The router lets the app have different pages (/pantry, /recipes, ...).
// - BrowserRouter changes the real web address, so links and the back button work.
// - MemoryRouter keeps the current page in memory instead. The hosted copy
//   uses it because pages on claude.ai aren't allowed to change their address.
const Router = backend.routerType === "memory" ? MemoryRouter : BrowserRouter;

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>
);
