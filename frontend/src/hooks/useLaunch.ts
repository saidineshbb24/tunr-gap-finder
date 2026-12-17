import { useCallback, useState } from "react";

// The splash shows once per browser session. After "Launch app" it stays out of the way until the tab is closed.
const KEY = "tgf.launched";

function read(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false; // storage blocked: show the splash, never crash
  }
}

export function useLaunch() {
  const [launched, setLaunched] = useState(read);
  const launch = useCallback(() => {
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      // storage blocked: the app still opens for this page view
    }
    setLaunched(true);
  }, []);
  /** Ends the demo session (D13: no login), so the splash shows again. */
  const leave = useCallback(() => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // storage blocked: nothing was stored, so the splash shows on the next load anyway
    }
    setLaunched(false);
  }, []);
  return { launched, launch, leave };
}
