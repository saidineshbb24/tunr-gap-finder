// Shapes of POST /assistant/ask (TRD 10 and 12.2, O4b). TRD 10 names the four response arrays; the item shapes
// below are defined here. Fields marked "Design extension" are not in TRD 10 yet.

/** The five engine tools the model may call (D16). */
export type AssistantTool = "turns" | "turn" | "rollup" | "resources" | "baselines";

export interface AskRequest {
  question: string;
  conversation_id?: string;
}

/** A screen the answer points to. `path` is an app route with its query, e.g. "/resources?step=Flooring". */
export interface AssistantLink {
  id: string;
  /** Short screen name shown on the link, e.g. "Scorecard" or "Turns". */
  label: string;
  path: string;
}

/** One engine number the answer quotes. */
export interface NumberUsed {
  /** Row text, e.g. "23.4 days · Summit Floors". */
  label: string;
  value: number;
  unit: "days" | "turns" | "pct" | "count";
  /** Exact text in `answer` to highlight, e.g. "23.4 own days". Optional; no highlight when absent or not found. */
  quote?: string;
  /** Id of the entry in `links` that shows this number. */
  link_id?: string;
}

/** Tool result as a small table, for the "Show the data as a table" toggle. */
export interface ToolResultTable {
  columns: string[];
  rows: (string | number | null)[][];
}

export interface ToolCall {
  tool: AssistantTool;
  /** Chip text, e.g. "resources · Lakeside · Sep–Nov". */
  label: string;
  /** The filters the model passed, same names as the API's common filters. */
  params: Record<string, unknown>;
  result?: ToolResultTable;
}

export interface AskResponse {
  answer: string;
  numbers_used: NumberUsed[];
  links: AssistantLink[];
  tool_calls: ToolCall[];
  /** Design extension: id to send back with a follow-up question (TRD 10 has it on the request only). */
  conversation_id?: string;
  /** Design extension: names in `answer` shown in bold, e.g. the resource the answer is about. */
  answer_entities?: string[];
}
