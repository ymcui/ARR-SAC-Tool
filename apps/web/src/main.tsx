import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { DashboardShell } from "@/components/dashboard-shell";
import "./globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <DashboardShell />
  </StrictMode>
);
