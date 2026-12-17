// Mock for POST /assistant/ask (O4b). The real endpoint runs the model over the five engine tools (TRD 12.2);
// here the answers are canned so the drawer can be checked against the Figma frame "05 · Property dashboard · Ask drawer".
import type { AskRequest, AskResponse } from "@/types/assistant.type";
import { type MockHandler, MockHttpError } from "./types";

const VENDOR_ANSWER: Omit<AskResponse, "conversation_id"> = {
  answer:
    "Summit Floors lost Lakeside the most days: 23.4 own days over 10 Flooring jobs, almost all of it overrun (20.1 days). The next vendor, Ortega Painting, lost 4.2 days.",
  answer_entities: ["Summit Floors"],
  numbers_used: [
    { label: "23.4 days · Summit Floors", value: 23.4, unit: "days", quote: "23.4 own days", link_id: "l1" },
    { label: "20.1 days overrun", value: 20.1, unit: "days", quote: "20.1 days", link_id: "l2" },
    { label: "4.2 days · Ortega Painting", value: 4.2, unit: "days", quote: "4.2 days", link_id: "l3" },
  ],
  links: [
    { id: "l1", label: "Scorecard", path: "/resources?step=Flooring&neighborhood=Lakeside" },
    { id: "l2", label: "Turns", path: "/?resource_id=V02&neighborhood=Lakeside&component=overrun" },
    { id: "l3", label: "Scorecard", path: "/resources?step=Paint&neighborhood=Lakeside" },
  ],
  tool_calls: [
    {
      tool: "resources",
      label: "resources · Lakeside · Sep–Nov",
      params: { neighborhood: ["Lakeside"], from: "2026-09-01", to: "2026-11-30" },
      result: {
        columns: ["Resource", "Step", "Jobs", "Own days", "Overrun"],
        rows: [
          ["Summit Floors", "Flooring", 10, 23.4, 20.1],
          ["Ortega Painting", "Paint", 7, 4.2, 2.8],
          ["Jae Kim", "Repairs", 9, 1.1, 0.2],
        ],
      },
    },
    {
      tool: "rollup",
      label: "rollup · neighborhood",
      params: { level: "neighborhood", from: "2026-09-01", to: "2026-11-30" },
      result: {
        columns: ["Neighborhood", "Days lost", "Late %"],
        rows: [
          ["Lakeside", 34, "42%"],
          ["Pine Ridge", 16, "31%"],
          ["Eagle Heights", 11, "24%"],
          ["Prairie View", 8, "20%"],
        ],
      },
    },
  ],
};

const GENERIC_ANSWER: Omit<AskResponse, "conversation_id"> = {
  answer: "Buckley has 9 late turns and 4 at-risk turns in the last 90 days. Overrun is the largest part of the days lost: 41 of 69 days.",
  answer_entities: ["Buckley"],
  numbers_used: [
    { label: "9 late turns", value: 9, unit: "turns", quote: "9 late turns", link_id: "l1" },
    { label: "4 at-risk turns", value: 4, unit: "turns", quote: "4 at-risk turns", link_id: "l1" },
    { label: "41 days overrun", value: 41, unit: "days", quote: "41 of 69 days", link_id: "l2" },
  ],
  links: [
    { id: "l1", label: "Turns", path: "/#turns" },
    { id: "l2", label: "Dashboard", path: "/" },
  ],
  tool_calls: [
    {
      tool: "rollup",
      label: "rollup · property · last 90 days",
      params: { level: "property", from: "2026-09-18", to: "2026-12-17" },
      result: {
        columns: ["Measure", "Value"],
        rows: [
          ["Late turns", 9],
          ["At-risk turns", 4],
          ["Days lost", 69],
          ["Overrun days", 41],
          ["Late start days", 19],
          ["Late assignment days", 9],
        ],
      },
    },
  ],
};

/** Guardrail (TRD 12.2): data we do not have is named, never estimated. */
const MISSING_DATA_ANSWER: Omit<AskResponse, "conversation_id"> = {
  answer:
    "I cannot answer that from the data. Turn Gap Finder has no weather, notice date or move-in date records yet, so any number would be an estimate.",
  numbers_used: [],
  links: [],
  tool_calls: [],
};

let nextId = 1;

export const handlers: MockHandler[] = [
  {
    method: "POST",
    path: "/assistant/ask",
    handle: ({ body }) => {
      const req = (body ?? {}) as Partial<AskRequest>;
      const q = typeof req.question === "string" ? req.question.trim() : "";
      if (!q) throw new MockHttpError(400, "Question is empty", "BadRequest");
      // Lets a developer see the failure state in the drawer.
      if (/simulate error/i.test(q)) throw new MockHttpError(503, "The assistant is unavailable", "ExplainerFailed");
      const conversation_id = req.conversation_id ?? `conv-${nextId++}`;
      const base = /weather|notice|move-in date/i.test(q) ? MISSING_DATA_ANSWER : /vendor|lakeside/i.test(q) ? VENDOR_ANSWER : GENERIC_ANSWER;
      return { ...base, conversation_id };
    },
  },
];
