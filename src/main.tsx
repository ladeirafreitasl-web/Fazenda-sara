import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
const Field = lazy(() => import("./features/field/Field"));
const fieldRoute = /^\/campo\/?$/.test(location.pathname);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {fieldRoute ? (
      <Suspense fallback={<p role="status">Abrindo caderno de campo…</p>}>
        <Field />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
