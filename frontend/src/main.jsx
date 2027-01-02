import React from "react";
import { createRoot } from "react-dom/client";

import App from "./App.jsx";

import "./styles/global.css";
import "./styles.css";
import "./styles/workspace.css";
import "./styles/premium.css";
import "./styles/editorial.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error('Could not find the root element "#root".');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
