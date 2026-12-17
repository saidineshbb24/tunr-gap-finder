import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

// Lazy routes, as csp-fe does (performance rule 4). Add S2 to S6 here.
const PropertyDashboard = lazy(() => import("@/routes/PropertyDashboard"));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<PropertyDashboard />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
