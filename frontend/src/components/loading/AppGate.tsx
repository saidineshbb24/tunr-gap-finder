import { type ReactNode, useEffect } from "react";
import { useHealth } from "@/api/health";
import { TopNav } from "@/components/layout/TopNav";
import { ErrorState } from "@/components/ui/States";
import { useLaunch } from "@/hooks/useLaunch";
import Splash from "@/routes/Splash";
import { DashboardSkeleton } from "./DashboardSkeleton";

const POLL_MS = 2_000;

/**
 * Entry flow: Splash ("Launch app") -> dashboard skeleton -> the app.
 * 1. Until the user launches, only the splash shows (once per browser session).
 * 2. After launch, GET /health is checked; while it is pending, or the backend is still loading data
 *    (polled every 2 s), the nav and the dashboard skeleton show. The page then shows its own skeleton
 *    while its data loads, so the hand-over is seamless.
 * 3. If /health fails, or the backend has no data folder, the error shows with its request_id, never the app.
 */
export function AppGate({ children }: { children: ReactNode }) {
  const { launched, launch } = useLaunch();
  // Only ask the backend once the user has launched.
  const health = useHealth({ refetchInterval: (q) => (q.state.data && !q.state.data.data_loaded ? POLL_MS : false), enabled: launched });
  const loaded = health.data?.data_loaded === true;
  const noDataDir = health.data !== undefined && !health.data.data_dir_exists && !loaded;
  // Once data is loaded, a later failed background refetch does not take the app away.
  const failed = launched && !loaded && (health.isError || noDataDir);

  useEffect(() => {
    if (!failed) return;
    if (health.isError) console.error("AppGate: GET /health failed", health.error);
    else console.error("AppGate: backend reports data_dir_exists false");
  }, [failed, health.isError, health.error]);

  if (!launched) return <Splash onLaunch={launch} />;

  if (failed) {
    const error = health.isError ? health.error : new Error("The backend found no data folder. Run the generator, then try again.");
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <ErrorState className="w-[520px] max-w-full" error={error} onRetry={() => void health.refetch()} />
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="flex w-full flex-col gap-5 px-4 pb-8 pt-4 sm:px-8 sm:pt-6 2xl:px-12" aria-busy="true">
        <TopNav />
        <DashboardSkeleton />
      </div>
    );
  }

  return <>{children}</>;
}
