import { useMutation } from "@tanstack/react-query";
import type { AskRequest, AskResponse } from "@/types/assistant.type";
import { apiRequest } from "./client";

/** Ask Turn Gap Finder (TRD 12.2 O4b). The engine computes every number; the model only explains them. */
export const useAskAssistant = () =>
  useMutation({
    mutationKey: ["assistant-ask"],
    mutationFn: (req: AskRequest) => apiRequest<AskResponse>("/assistant/ask", { method: "POST", body: req }),
  });
