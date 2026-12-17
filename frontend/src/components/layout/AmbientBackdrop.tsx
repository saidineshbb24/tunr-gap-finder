/**
 * Page background for the dashboard: a pale gradient with three soft spheres (blue, pink, purple) that each travel a big, slow circle.
 * The spheres are radial gradients, not blurred elements, so the motion is cheap. Reduced-motion users get them still.
 */
export function AmbientBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-linear-to-b from-[#f8faff] to-[#eef2f8] dark:from-[#0b0d14] dark:to-[#0e1019]">
      <div
        className="orb orb-a left-[5%] top-[-25vh] h-[70vh] w-[70vh]"
        style={{ background: "radial-gradient(circle at center, rgba(96,165,250,0.22) 0%, rgba(96,165,250,0) 70%)" }}
      />
      <div
        className="orb orb-b right-[-10vh] top-[30vh] h-[75vh] w-[75vh]"
        style={{ background: "radial-gradient(circle at center, rgba(244,114,182,0.1) 0%, rgba(244,114,182,0) 70%)" }}
      />
      <div
        className="orb orb-c bottom-[-30vh] left-[-10vh] h-[80vh] w-[80vh]"
        style={{ background: "radial-gradient(circle at center, rgba(167,139,250,0.2) 0%, rgba(167,139,250,0) 70%)" }}
      />
    </div>
  );
}
