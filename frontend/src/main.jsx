
import React from "react";
import { createRoot } from "react-dom/client";

import App from "./App.jsx";

// Global design system: applies throughout the application.
import "./styles/global.css";

// Additional styles used by existing modules.
import "./styles.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error('Could not find the root element "#root".');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
