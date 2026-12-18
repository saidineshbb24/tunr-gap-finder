// Figma "01 · Splash": the first screen of a session (shown by AppGate), also at /welcome. No top nav.
import { useNavigate } from "react-router-dom";
import dot from "@/assets/loading/dot.svg";
import turnopsTile from "@/assets/brand/turnops-tile.png";
import dashboardDark from "@/assets/splash/dashboard-dark.png";
import dashboardLight from "@/assets/splash/dashboard-light.png";
import impactDark from "@/assets/splash/impact-dark.png";
import impactLight from "@/assets/splash/impact-light.png";
import resourcesDark from "@/assets/splash/resources-dark.png";
import resourcesLight from "@/assets/splash/resources-light.png";
import turnDark from "@/assets/splash/turn-dark.png";
import turnLight from "@/assets/splash/turn-light.png";
import { GlowBackdrop } from "@/components/loading/GlowBackdrop";
import Heatwave from "@/components/loading/Heatwave";
import { Icon } from "@/components/ui/IconCircle";
import SpecularButton from "@/components/ui/SpecularButton";
import { useLaunch } from "@/hooks/useLaunch";
import { useTheme } from "@/hooks/useTheme";
import { componentColor } from "@/theme/tokens";
import { ScreenPreview } from "./splash/ScreenPreview";

// Brand colours only (brand guidelines: status colours are never decoration). Light: the brand blues. Dark: the app's dark primaries.
const HEAT_LIGHT = ["#DBEAFE", "#93C5FD", "#60A5FA", "#2563EB", "#1D4ED8"];
const HEAT_DARK = ["#1E1B4B", "#3B3F9A", "#5B6CF0", "#8B7CF6", "#C7D2FE"];

/** `onLaunch` comes from AppGate. At /welcome there is none, so the button marks the session launched and opens home. */
export default function Splash({ onLaunch }: { onLaunch?: () => void }) {
  const navigate = useNavigate();
  const { launch } = useLaunch();
  const dark = useTheme().mode === "dark";
  const handleLaunch = () => {
    if (onLaunch) return onLaunch();
    launch();
    navigate("/");
  };
  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden">
      {/* The old glow stays underneath: without WebGL2 the Heatwave draws nothing and the screen looks as before. */}
      <GlowBackdrop />
      <Heatwave
        aria-hidden
        className="pointer-events-none !absolute inset-0"
        colors={dark ? HEAT_DARK : HEAT_LIGHT}
        source="bottom"
        fill={dark ? 0.22 : 0.16}
        haze={dark ? 0.3 : 0.2}
        heat={dark ? 1.1 : 0.9}
        opacity={dark ? 0.95 : 0.75}
      />
      {/* Soft scrim behind the headline and button so the text keeps its contrast over the brightest arcs. */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,#f8faffe6,#f8faff99_55%,transparent)] dark:bg-[radial-gradient(closest-side,#0b0d14d9,#0b0d1480_55%,transparent)]" />

      {/* Previews of the real screens around the hero (synthetic demo data), offset from the page centre. From 1400 px wide,
          where all four fit beside the headline without running off the screen. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden min-[1400px]:block">
        <ScreenPreview label="Turn page" side="left" light={turnLight} dark={turnDark} isDark={dark} width={420} rotate={-4} delay={0} metrics={[{ value: "+25.9 d", label: "predicted slip", tone: componentColor.overrun }, { value: "Grounds", label: "root step" }]} className="left-[calc(50%-700px)] top-[calc(50%-330px)]" />
        <ScreenPreview label="Impact" side="right" light={impactLight} dark={impactDark} isDark={dark} width={390} rotate={3} delay={2.2} metrics={[{ value: "$8,520", label: "a year per day saved" }, { value: "118.7", label: "calendar days" }]} className="left-[calc(50%+290px)] top-[calc(50%-340px)]" />
        <ScreenPreview label="Resources" side="left" light={resourcesLight} dark={resourcesDark} isDark={dark} width={420} rotate={3} delay={4.5} metrics={[{ value: "1.9 d", label: "lost per job, Summit Floors", tone: componentColor.overrun }, { value: "15%", label: "on time" }]} className="left-[calc(50%-700px)] top-[calc(50%+120px)]" />
        <ScreenPreview label="Dashboard" side="right" light={dashboardLight} dark={dashboardDark} isDark={dark} width={240} rotate={-3} delay={6.7} metrics={[{ value: "280 d", label: "own days lost" }, { value: "65%", label: "overrun", tone: componentColor.overrun }]} className="left-[calc(50%+420px)] top-[calc(50%-110px)]" />
      </div>

      <main className="relative flex flex-col items-center gap-5.5 px-6 text-center">
        <img src={turnopsTile} alt="TurnOps logo" width={112} height={112} className="size-28 shadow-[0_17.6px_40px_-9.6px_#2663eb59]" />
        <div className="flex flex-col items-center gap-3">
          <h1 className="text-[56px] font-semibold leading-[1.2] tracking-[-1.96px] text-ink">
            Turn<span className="text-gradient">Ops</span>
          </h1>
          <p className="text-lg leading-6.5 text-ink-3">See where every turn loses days, and close the gap before move-in.</p>
        </div>
        {/* Not in the Figma frame: the splash needs a way into the app. */}
        {/* React Bits Specular Button in the brand blue: a light edge that follows the pointer. */}
        <SpecularButton
          size="md"
          radius={999}
          className="mt-2 shadow-[0_18px_40px_-6px_rgba(15,23,42,0.75),0_6px_14px_-4px_rgba(15,23,42,0.5)]! focus-visible:outline-offset-4! focus-visible:outline-primary-300! dark:shadow-[0_0_24px_2px_rgba(255,255,255,0.16),0_0_6px_0_rgba(255,255,255,0.22)]!"
          onClick={handleLaunch}
          autoFocus
          tint={dark ? "#5B6CF0" : "#2563EB"}
          tintOpacity={dark ? 0.85 : 0.95}
          textColor="#ffffff"
          lineColor={dark ? "#C7D2FE" : "#ffffff"}
          baseColor={dark ? "#3B3F9A" : "#93C5FD"}
          idleIntensity={0.45}
        >
          Launch app
        </SpecularButton>
      </main>

      <footer className="absolute bottom-14 left-1/2 flex -translate-x-1/2 items-center gap-2.5 whitespace-nowrap text-[13px]">
        <span className="font-medium text-ink-3">Hunt · Operations</span>
        <Icon src={dot} size={4} />
        <span className="text-muted">Hackathon 2026</span>
        <Icon src={dot} size={4} />
      </footer>
    </div>
  );
}
