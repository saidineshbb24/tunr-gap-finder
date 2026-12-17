import type { MockHandler } from "./types";

export const handlers: MockHandler[] = [
  { method: "GET", path: "/health", handle: () => ({ status: "ok", service: "turn-gap-finder (mock)", data_dir_exists: true, data_loaded: true }) },
];
