import type { AskResponse } from "@/types/assistant.type";

export interface Segment {
  text: string;
  kind: "plain" | "number" | "entity";
}

/** Split the answer so quoted engine numbers (blue) and named entities (bold) can be emphasised. Text that is not found stays plain. */
export function highlightAnswer(res: Pick<AskResponse, "answer" | "numbers_used" | "answer_entities">): Segment[] {
  const text = res.answer ?? "";
  const ranges: { start: number; end: number; kind: Segment["kind"] }[] = [];
  const claim = (needle: string | undefined, kind: Segment["kind"]) => {
    if (!needle) return;
    let from = 0;
    while (from <= text.length) {
      const at = text.indexOf(needle, from);
      if (at < 0) return;
      const end = at + needle.length;
      if (!ranges.some((r) => at < r.end && end > r.start)) {
        ranges.push({ start: at, end, kind });
        return;
      }
      from = at + 1;
    }
  };
  (res.numbers_used ?? []).forEach((n) => claim(n.quote, "number"));
  (res.answer_entities ?? []).forEach((e) => claim(e, "entity"));
  ranges.sort((a, b) => a.start - b.start);

  const out: Segment[] = [];
  let pos = 0;
  for (const r of ranges) {
    if (r.start > pos) out.push({ text: text.slice(pos, r.start), kind: "plain" });
    out.push({ text: text.slice(r.start, r.end), kind: r.kind });
    pos = r.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), kind: "plain" });
  return out;
}
