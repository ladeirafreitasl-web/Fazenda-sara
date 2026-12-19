import { StrictMode, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
const Field = lazy(() => import("./features/field/Field"));
const fieldRoute = /^\/campo\/?$/.test(location.pathname);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {fieldRoute ? (
      <Suspense
        fallback={
          <p role="status" className="loading-field">
            <img
              src="/marca.svg"
              width="72"
              height="72"
              alt="Vale das Araras"
            />
            Abrindo caderno de campo…
          </p>
        }
      >
        <Field />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
