import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { AppGate } from "@/components/loading/AppGate";

// Lazy routes, as csp-fe does (performance rule 4).
const PropertyDashboard = lazy(() => import("@/routes/PropertyDashboard"));
const Neighborhoods = lazy(() => import("@/routes/Neighborhoods"));
const TurnDetail = lazy(() => import("@/routes/TurnDetail"));
const Resources = lazy(() => import("@/routes/Resources"));
const Money = lazy(() => import("@/routes/Money"));
const Splash = lazy(() => import("@/routes/Splash"));
const Turns = lazy(() => import("@/routes/Turns"));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/welcome" element={<Splash />} />
          <Route
            element={
              <AppGate>
                <AppShell />
              </AppGate>
            }
          >
            <Route index element={<PropertyDashboard />} />
            <Route path="neighborhoods" element={<Neighborhoods />} />
            <Route path="turns" element={<Turns />} />
            <Route path="turns/:turnId" element={<TurnDetail />} />
            <Route path="resources" element={<Resources />} />
            <Route path="money" element={<Money />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
