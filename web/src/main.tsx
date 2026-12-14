import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import RazorPage from "./pages/RazorPage";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RazorPage />
  </StrictMode>,
);
