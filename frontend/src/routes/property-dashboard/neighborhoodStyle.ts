import home4Blue from "@/assets/icons/home4-blue.svg";
import home4Pink from "@/assets/icons/home4-pink.svg";
import home4Teal from "@/assets/icons/home4-teal.svg";
import home4Violet from "@/assets/icons/home4-violet.svg";

/** Tile colour per neighborhood, as in the Figma action table and "Next move-in ready" list. */
const STYLES = [
  { tile: "bg-primary-100", text: "text-primary", icon: home4Blue },
  { tile: "bg-[#ccfbf1]", text: "text-[#0f766e]", icon: home4Teal },
  { tile: "bg-[#ede9fe]", text: "text-[#6d28d9]", icon: home4Violet },
  { tile: "bg-[#fce7f3]", text: "text-[#be185d]", icon: home4Pink },
];
const KNOWN: Record<string, number> = { Lakeside: 0, "Pine Ridge": 1, "Eagle Heights": 2, "Prairie View": 3 };

export function neighborhoodStyle(name: string) {
  const i = KNOWN[name] ?? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % STYLES.length;
  return STYLES[i];
}

/** Two letters from a unit code, e.g. "LK-214" -> "LK". */
export function unitPrefix(unit: string) {
  return unit.split("-")[0].slice(0, 2).toUpperCase();
}
