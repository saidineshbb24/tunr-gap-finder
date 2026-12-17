import { Dropdown } from "antd";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import userIcon from "@/assets/icons/user.svg";
import { DEMO_MANAGER } from "@/config/demo";
import { useLaunch } from "@/hooks/useLaunch";
import { cx } from "../ui/cx";
import { Icon } from "../ui/IconCircle";

// Inline so the icon takes the row's text colour (greyed when disabled, red for log out).
function SettingsGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 19 19" fill="currentColor" aria-hidden>
      <path d="M2.64374 13.4585C2.30154 12.8658 2.04469 12.2472 1.86939 11.617C2.63926 11.2242 3.16645 10.4237 3.16645 9.50016C3.16645 8.57731 2.64005 7.77733 1.87113 7.3842C2.22478 6.1089 2.89637 4.92121 3.85125 3.95042C4.57639 4.42079 5.53324 4.47714 6.33311 4.01533C7.13299 3.55352 7.56261 2.69669 7.51782 1.83353C8.83603 1.49198 10.2004 1.5042 11.4816 1.83557C11.4376 2.69805 11.8672 3.55389 12.6664 4.01533C13.4663 4.47713 14.4231 4.42079 15.1482 3.95047C15.6064 4.41739 16.0136 4.94911 16.3558 5.54183C16.698 6.13455 16.9549 6.75311 17.1302 7.38331C16.3603 7.77612 15.8331 8.5766 15.8331 9.50016C15.8331 10.4231 16.3595 11.223 17.1284 11.6161C16.7748 12.8914 16.1032 14.0791 15.1483 15.0499C14.4231 14.5796 13.4663 14.5232 12.6664 14.985C11.8665 15.4468 11.437 16.3037 11.4817 17.1668C10.1636 17.5083 8.79922 17.4962 7.51793 17.1648C7.56193 16.3022 7.13235 15.4464 6.33311 14.985C5.53326 14.5232 4.57646 14.5795 3.85133 15.0498C3.39322 14.5829 2.98594 14.0512 2.64374 13.4585ZM7.12478 13.6138C7.98879 14.1126 8.6093 14.9013 8.90649 15.8063C9.30097 15.8439 9.69807 15.8444 10.0926 15.8076C10.3897 14.9021 11.0103 14.1129 11.8748 13.6138C12.7392 13.1147 13.733 12.9719 14.6658 13.1673C14.8949 12.844 15.093 12.4998 15.2577 12.1394C14.6226 11.4295 14.2498 10.4978 14.2498 9.50016C14.2498 8.5025 14.6226 7.57087 15.2577 6.86098C15.1753 6.68206 15.0843 6.50609 14.9846 6.3335C14.8849 6.1609 14.778 5.99409 14.6643 5.83333C13.732 6.02835 12.7388 5.88536 11.8748 5.38654C11.0107 4.88771 10.3903 4.099 10.093 3.19402C9.69863 3.15649 9.30145 3.15595 8.90696 3.19273C8.60985 4.09823 7.98918 4.88747 7.12478 5.38654C6.26034 5.88562 5.26652 6.02849 4.3338 5.83302C4.10467 6.15632 3.90658 6.50051 3.74186 6.86088C4.37697 7.5708 4.74978 8.5025 4.74978 9.50016C4.74978 10.4978 4.37699 11.4295 3.74186 12.1393C3.82428 12.3183 3.9153 12.4942 4.01495 12.6668C4.1146 12.8394 4.22148 13.0062 4.33526 13.167C5.26757 12.972 6.2608 13.115 7.12478 13.6138ZM9.49976 11.8752C8.18813 11.8752 7.12478 10.8119 7.12478 9.50016C7.12478 8.18852 8.18813 7.12517 9.49976 7.12517C10.8115 7.12517 11.8748 8.18852 11.8748 9.50016C11.8748 10.8119 10.8115 11.8752 9.49976 11.8752ZM9.49976 10.2918C9.937 10.2918 10.2914 9.9374 10.2914 9.50016C10.2914 9.06292 9.937 8.70849 9.49976 8.70849C9.06252 8.70849 8.7081 9.06292 8.7081 9.50016C8.7081 9.9374 9.06252 10.2918 9.49976 10.2918Z" />
    </svg>
  );
}

function LogoutGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M5 22C4.44772 22 4 21.5523 4 21V3C4 2.44772 4.44772 2 5 2H19C19.5523 2 20 2.44772 20 3V6H18V4H6V20H18V18H20V21C20 21.5523 19.5523 22 19 22H5ZM18 16V13H11V11H18V8L23 12L18 16Z" />
    </svg>
  );
}

function Row({ icon, label, onClick, disabled, danger }: { icon: ReactNode; label: string; onClick?: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium",
        disabled ? "cursor-not-allowed text-subtle" : "cursor-pointer hover:bg-well",
        !disabled && (danger ? "text-failure hover:bg-late-bg" : "text-ink"),
      )}
    >
      {icon}
      {label}
    </button>
  );
}

/** Avatar in the top nav. Opens the profile menu: who is signed in, Settings and Log out. */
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
          {/* No settings screen is designed yet, so the row shows but cannot be clicked. */}
          <Row icon={<SettingsGlyph />} label="Settings" disabled />
          <Row icon={<LogoutGlyph />} label="Log out" danger onClick={logOut} />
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
