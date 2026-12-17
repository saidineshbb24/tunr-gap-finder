import checkMutedSm from "@/assets/turn-detail/check-muted-sm.svg";
import checkMuted from "@/assets/turn-detail/check-muted.svg";
import dropBlue from "@/assets/turn-detail/drop-blue.svg";
import dropMutedSm from "@/assets/turn-detail/drop-muted-sm.svg";
import dropWhite from "@/assets/turn-detail/drop-white.svg";
import gridWhiteSm from "@/assets/turn-detail/grid-white-sm.svg";
import gridWhite from "@/assets/turn-detail/grid-white.svg";
import inspectionWhiteSm from "@/assets/turn-detail/inspection-white-sm.svg";
import inspectionWhite from "@/assets/turn-detail/inspection-white.svg";
import paintWhiteSm from "@/assets/turn-detail/paint-white-sm.svg";
import paintWhite from "@/assets/turn-detail/paint-white.svg";
import repairsWhiteSm from "@/assets/turn-detail/repairs-white-sm.svg";
import repairsWhite from "@/assets/turn-detail/repairs-white.svg";
import { Icon } from "@/components/ui/IconCircle";
import type { Step } from "@/types/common.type";

export type IconTone = "white" | "blue" | "muted";

type Variants = Partial<Record<IconTone, string>>;

// Exact Figma exports per step, size and tone. 20 px: journey and summary cards; 17 px: steps table and callout.
const LG: Partial<Record<Step, Variants>> = {
  Inspection: { white: inspectionWhite },
  Repairs: { white: repairsWhite },
  Paint: { white: paintWhite },
  Flooring: { white: gridWhite },
  Cleaning: { white: dropWhite, blue: dropBlue },
  "Final QA": { muted: checkMuted },
};
const SM: Partial<Record<Step, Variants>> = {
  Inspection: { white: inspectionWhiteSm },
  Repairs: { white: repairsWhiteSm },
  Paint: { white: paintWhiteSm },
  Flooring: { white: gridWhiteSm },
  Cleaning: { muted: dropMutedSm },
  "Final QA": { muted: checkMutedSm },
};

// The design only exports the tones its story needs. For other turns the same glyph is recoloured with a CSS filter
// (the asset itself is untouched).
const TINT: Record<IconTone, string> = {
  white: "brightness-0 invert",
  blue: "[filter:brightness(0)_saturate(100%)_invert(29%)_sepia(94%)_saturate(2780%)_hue-rotate(215deg)_brightness(95%)]",
  muted: "brightness-0 opacity-45",
};

export function StepIcon({ step, tone, size }: { step: Step; tone: IconTone; size: 20 | 17 }) {
  // Steps without an exported glyph (Pest Control, Grounds, Re-Key and so on) use the repairs glyph, recoloured below.
  const set = (size === 20 ? LG : SM)[step] ?? (size === 20 ? LG : SM).Repairs!;
  const exact = set[tone];
  if (exact) return <Icon src={exact} size={size} />;
  const fallback = set.white ?? set.muted ?? set.blue ?? (size === 20 ? LG : SM)["Final QA"]!.muted!;
  return <Icon src={fallback} size={size} className={TINT[tone]} />;
}
