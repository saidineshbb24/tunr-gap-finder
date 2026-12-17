import pinBlue from "@/assets/neighborhoods/map-pin-blue.svg";
import pinPink from "@/assets/neighborhoods/map-pin-pink.svg";
import pinTeal from "@/assets/neighborhoods/map-pin-teal.svg";
import pinViolet from "@/assets/neighborhoods/map-pin-violet.svg";
import { neighborhoodStyle } from "@/routes/property-dashboard/neighborhoodStyle";

const PIN: Record<string, string> = {
  "bg-primary-100": pinBlue,
  "bg-[#ccfbf1]": pinTeal,
  "bg-[#ede9fe]": pinViolet,
  "bg-[#fce7f3]": pinPink,
};

/** Same tile colour per neighborhood as S1, with the map pin the S2 frame uses. */
export function pinStyle(name: string) {
  const s = neighborhoodStyle(name);
  return { tile: s.tile, icon: PIN[s.tile] ?? pinBlue };
}
