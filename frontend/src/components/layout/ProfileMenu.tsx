import { Dropdown } from "antd";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import userIcon from "@/assets/icons/user.svg";
import { DEMO_MANAGER } from "@/config/demo";
import { useLaunch } from "@/hooks/useLaunch";
import HoldButton from "../ui/HoldButton";
import { Icon } from "../ui/IconCircle";

// Inline so the icon takes the row's text colour (red for log out).
function LogoutGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M5 22C4.44772 22 4 21.5523 4 21V3C4 2.44772 4.44772 2 5 2H19C19.5523 2 20 2.44772 20 3V6H18V4H6V20H18V18H20V21C20 21.5523 19.5523 22 19 22H5ZM18 16V13H11V11H18V8L23 12L18 16Z" />
    </svg>
  );
}


/** Avatar in the top nav. Opens the profile menu: who is signed in and Log out. */
export function ProfileMenu() {
  const navigate = useNavigate();
  const { leave } = useLaunch();
  const [open, setOpen] = useState(false);

  const logOut = () => {
    setOpen(false);
    leave(); // D13: no login, so log out ends the demo session and shows the splash again
    navigate("/welcome");
  };

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      popupRender={() => (
        <div role="menu" aria-label="Profile" className="flex w-56 flex-col rounded-2xl bg-surface p-1.5 shadow-card">
          <div className="px-2.5 pb-2 pt-1.5 text-sm font-semibold text-ink">{DEMO_MANAGER.name}</div>
          <div className="mx-1 mb-1 h-px bg-line" />
          {/* React Bits Hold Button: hold for 1.2 s (or hold Space or Enter) to log out, so a stray click never ends the session. */}
          <div className="px-1 pb-1 pt-0.5">
            <HoldButton
              size="sm"
              radius={10}
              holdTime={1200}
              icon={<LogoutGlyph />}
              doneLabel="Logging out"
              backgroundColor="var(--color-late-bg)"
              fillColor="var(--color-failure)"
              textColor="var(--color-failure)"
              fillTextColor="#ffffff"
              onHold={logOut}
              className="w-full"
            >
              Hold to log out
            </HoldButton>
          </div>
        </div>
      )}
    >
      <button
        type="button"
        aria-label={`Signed in as ${DEMO_MANAGER.name}. Open profile menu`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="ml-1.5 flex size-[42px] cursor-pointer items-center justify-center overflow-hidden rounded-full bg-avatar-gradient ring-2 ring-surface"
      >
        <Icon src={userIcon} size={22} />
      </button>
    </Dropdown>
  );
}
