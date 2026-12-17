import { createContext, useContext } from "react";

export interface AskState {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Open the drawer with a question already filled in. */
  ask: (question?: string) => void;
  pendingQuestion: string | null;
  clearPending: () => void;
}

export const AskContext = createContext<AskState | null>(null);

/** The "Ask" button sits on every screen and opens the assistant side panel (TRD 11.1, O4b). */
export function useAsk(): AskState {
  const ctx = useContext(AskContext);
  if (!ctx) throw new Error("useAsk must be used inside AppShell");
  return ctx;
}
