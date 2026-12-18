import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { AppGate } from "@/components/loading/AppGate";
import { GlowTracker } from "@/components/ui/GlowTracker";

// Lazy routes, as csp-fe does (performance rule 4).
const PropertyDashboard = lazy(() => import("@/routes/PropertyDashboard"));
const Neighborhoods = lazy(() => import("@/routes/Neighborhoods"));
const TurnDetail = lazy(() => import("@/routes/TurnDetail"));
const Resources = lazy(() => import("@/routes/Resources"));
const Money = lazy(() => import("@/routes/Money"));
const Splash = lazy(() => import("@/routes/Splash"));
const Story = lazy(() => import("@/routes/Story"));

/** Money was renamed Impact: old links and bookmarks keep their filters. */
function MoneyRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/impact", search }} replace />;
}
const Turns = lazy(() => import("@/routes/Turns"));

export default function App() {
  return (
    <BrowserRouter>
      <GlowTracker />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/welcome" element={<Splash />} />
          <Route path="/story" element={<Story />} />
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
            <Route path="impact" element={<Money />} />
            <Route path="money" element={<MoneyRedirect />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
