// Figma "01 · Splash": the first screen of a session (shown by AppGate), also at /welcome. No top nav.
import { useNavigate } from "react-router-dom";
import calendarViolet from "@/assets/loading/calendar-violet.svg";
import checkGreen from "@/assets/loading/check-green.svg";
import dot from "@/assets/loading/dot.svg";
import homeLogo52 from "@/assets/loading/home-logo-52.svg";
import layoutGridBlue from "@/assets/loading/layout-grid-blue.svg";
import timeAmber from "@/assets/loading/time-amber.svg";
import { GlowBackdrop, LogoMark } from "@/components/loading/GlowBackdrop";
import { Icon } from "@/components/ui/IconCircle";
import { PillButton } from "@/components/ui/PillButton";
import { useLaunch } from "@/hooks/useLaunch";
import { FloatCard } from "./splash/FloatCard";

/** `onLaunch` comes from AppGate. At /welcome there is none, so the button marks the session launched and opens home. */
export default function Splash({ onLaunch }: { onLaunch?: () => void }) {
  const navigate = useNavigate();
  const { launch } = useLaunch();
  const handleLaunch = () => {
    if (onLaunch) return onLaunch();
    launch();
    navigate("/");
  };
  return (
    <div className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden">
      <GlowBackdrop />

      {/* Decorative example cards around the hero (offsets from the page centre, as in the 1440 x 1024 frame). */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
        <FloatCard className="left-[calc(50%-470px)] top-[calc(50%-276px)]" rotate={-4} circle="bg-risk-bg" icon={timeAmber} title="+6.0 days" detail="LK-214 predicted slip" />
        <FloatCard className="left-[calc(50%+285px)] top-[calc(50%-292px)]" rotate={4} circle="bg-primary-100" icon={layoutGridBlue} title="Flooring overrun" detail="Root step · 4.0 of 6.0 days" />
        <FloatCard className="left-[calc(50%-493px)] top-[calc(50%+178px)]" rotate={3} circle="bg-ok-bg" icon={checkGreen} title="On track" detail="PR-112 move-in ready Tue 15 Dec" />
        <FloatCard className="left-[calc(50%+280px)] top-[calc(50%+178px)]" rotate={-3} circle="bg-[#ede9fe] dark:bg-[#2b2552]" icon={calendarViolet} title="Move-in ready" detail="Sat 19 Dec · planned" />
      </div>

      <main className="relative flex flex-col items-center gap-5.5 px-6 text-center">
        <LogoMark size={80} radius={24} icon={homeLogo52} iconSize={36} shadow="0 17.6px 40px -9.6px #2663eb59" />
        <div className="flex flex-col items-center gap-3">
          <h1 className="text-[56px] font-semibold leading-[1.2] tracking-[-1.96px] text-ink">
            Turn <span className="text-gradient">Gap</span> Finder
          </h1>
          <p className="text-lg leading-6.5 text-ink-3">See where every turn loses days, and close the gap before move-in.</p>
        </div>
        {/* Not in the Figma frame: the splash needs a way into the app. */}
        <PillButton variant="primary" className="mt-2" onClick={handleLaunch} autoFocus>
          Launch app
        </PillButton>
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
