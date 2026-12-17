import glowBottomLeft from "@/assets/loading/glow-bottom-left.svg";
import glowBottomRight from "@/assets/loading/glow-bottom-right.svg";
import glowTop from "@/assets/loading/glow-top.svg";

/**
 * Soft page background shared by the Splash and App loader frames: a pale vertical gradient
 * with three blurred colour blobs. The SVGs carry their own blur, so they are drawn larger than the blob box.
 */
export function GlowBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-linear-to-b from-[#f8faff] to-[#eef2f8] dark:from-[#0b0d14] dark:to-[#0e1019]">
      <div className="absolute left-[calc(50%-400px)] top-[-180px] h-[520px] w-[620px]">
        <div className="absolute inset-[-38.46%_-32.26%]"><img src={glowTop} alt="" className="block size-full max-w-none" /></div>
      </div>
      <div className="absolute left-[calc(50%+40px)] top-[560px] h-[480px] w-[620px]">
        <div className="absolute inset-[-41.67%_-32.26%]"><img src={glowBottomRight} alt="" className="block size-full max-w-none" /></div>
      </div>
      <div className="absolute left-[-160px] top-[600px] h-[380px] w-[460px]">
        <div className="absolute inset-[-47.37%_-39.13%]"><img src={glowBottomLeft} alt="" className="block size-full max-w-none" /></div>
      </div>
    </div>
  );
}

/** The app's logo tile: blue gradient square with a white home icon and a glassy rim. */
export function LogoMark({
  size,
  radius,
  icon,
  iconSize,
  shadow,
}: {
  size: number;
  radius: number;
  icon: string;
  iconSize: number;
  shadow: string;
}) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden border-2 border-white/60"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        boxShadow: shadow,
        backgroundImage:
          "linear-gradient(225deg, #60a5fa 14.6%, #1d4ed8 85.4%)",
      }}
    >
      <img
        src={icon}
        alt=""
        aria-hidden
        width={iconSize}
        height={iconSize}
        className="relative block"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_2px_0_0_#ffffff59]"
      />
    </span>
  );
}
