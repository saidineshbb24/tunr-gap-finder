import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { Outlet } from "react-router-dom";
import { AskContext, type AskState } from "../assistant/AskContext";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { TopNav } from "./TopNav";

// The drawer is not on screen until asked for, so load it lazily (performance rule 4).
const AskDrawer = lazy(() => import("../assistant/AskDrawer"));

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
