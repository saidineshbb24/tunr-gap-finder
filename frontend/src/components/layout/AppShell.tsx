import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";
import { AskContext, type AskState } from "../assistant/AskContext";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { TopNav } from "./TopNav";

// The drawer is not on screen until asked for, so load it lazily (performance rule 4).
const AskDrawer = lazy(() => import("../assistant/AskDrawer"));

/**
 * Opens every new screen at the top. Runs when the path changes (a filter change only touches the query, so it keeps the
 * scroll), but not on Back or Forward, which keep the browser's own position, and not when the link points at a spot
 * on the page (#turns), which that page scrolls to itself. Rendered before the page, so its effect runs first.
 */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const navigation = useNavigationType();
  useEffect(() => {
    if (navigation === "POP" || hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    // Only the path triggers it: filters replace the URL (a REPLACE navigation) and must not jump the page to the top.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return null;
}

/** Top nav, page content and the Ask side panel. Pages render their own header. */
export function AppShell() {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const [pendingQuestion, setPending] = useState<string | null>(null);

  const ask = useCallback((question?: string) => {
    setPending(question ?? null);
    setEverOpened(true);
    setOpen(true);
  }, []);

  const value = useMemo<AskState>(
    () => ({
      open,
      setOpen: (o) => {
        if (o) setEverOpened(true);
        setOpen(o);
      },
      ask,
      pendingQuestion,
      clearPending: () => setPending(null),
    }),
    [open, ask, pendingQuestion],
  );

  return (
    <AskContext.Provider value={value}>
      {/* One page background for every screen in the shell: slow drifting blue, pink and purple glow. */}
      <AmbientBackdrop />
      <div className="flex w-full flex-col gap-5 px-4 pb-8 pt-4 sm:px-8 sm:pt-6 2xl:px-12">
        <ScrollToTop />
        <TopNav />
        <Outlet />
      </div>
      {everOpened && (
        <Suspense fallback={null}>
          <AskDrawer />
        </Suspense>
      )}
    </AskContext.Provider>
  );
}
