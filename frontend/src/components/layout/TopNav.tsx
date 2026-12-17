import { NavLink, useLocation, useNavigate } from "react-router-dom";
import homeWhite from "@/assets/icons/home-white.svg";
import { useFilterSearch } from "@/hooks/useFilters";
import { useTheme } from "@/hooks/useTheme";
import { Icon, IconCircle } from "../ui/IconCircle";
import { SegmentedTabs } from "../ui/SegmentedTabs";
import { ProfileMenu } from "./ProfileMenu";

type TabKey = "dashboard" | "turns" | "resources" | "money";

const TABS: { key: TabKey; label: string; to: string }[] = [
  { key: "dashboard", label: "Dashboard", to: "/" },
  { key: "turns", label: "Turns", to: "/turns" },
  { key: "resources", label: "Resources", to: "/resources" },
  { key: "money", label: "Money", to: "/money" },
];

/** Moon in light mode, sun in dark mode. 42px round button. */
function ThemeToggle() {
  const { mode, toggle } = useTheme();
  const dark = mode === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={dark}
      title={dark ? "Light theme" : "Dark theme"}
      className="flex size-[42px] cursor-pointer items-center justify-center rounded-full bg-canvas text-ink-2"
    >
      {dark ? (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M12 18C8.68629 18 6 15.3137 6 12C6 8.68629 8.68629 6 12 6C15.3137 6 18 8.68629 18 12C18 15.3137 15.3137 18 12 18ZM12 16C14.2091 16 16 14.2091 16 12C16 9.79086 14.2091 8 12 8C9.79086 8 8 9.79086 8 12C8 14.2091 9.79086 16 12 16ZM11 1H13V4H11V1ZM11 20H13V23H11V20ZM3.51472 4.92893L4.92893 3.51472L7.05025 5.63604L5.63604 7.05025L3.51472 4.92893ZM16.9497 18.364L18.364 16.9497L20.4853 19.0711L19.0711 20.4853L16.9497 18.364ZM19.0711 3.51472L20.4853 4.92893L18.364 7.05025L16.9497 5.63604L19.0711 3.51472ZM5.63604 16.9497L7.05025 18.364L4.92893 20.4853L3.51472 19.0711L5.63604 16.9497ZM23 11V13H20V11H23ZM4 11V13H1V11H4Z" />
        </svg>
      ) : (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M10 7C10 10.866 13.134 14 17 14C18.9584 14 20.729 13.1957 21.9995 11.8995C22 11.933 22 11.9665 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C12.0335 2 12.067 2 12.1005 2.00049C10.8043 3.27098 10 5.04157 10 7ZM4 12C4 16.4183 7.58172 20 12 20C15.0583 20 17.7158 18.2839 19.062 15.7621C18.3945 15.9187 17.7035 16 17 16C12.0294 16 8 11.9706 8 7C8 6.29648 8.08133 5.60547 8.2379 4.938C5.71611 6.28423 4 8.9417 4 12Z" />
        </svg>
      )}
    </button>
  );
}

function activeTab(pathname: string): TabKey {
  const hit = TABS.find((t) => t.to !== "/" && pathname.startsWith(t.to));
  return hit?.key ?? "dashboard";
}

export function TopNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const search = useFilterSearch();
  return (
    <nav className="flex w-full flex-wrap items-center gap-y-3 rounded-[28px] bg-surface py-3 pl-4 pr-3 shadow-card md:flex-nowrap md:rounded-full md:pl-5">
      <NavLink to={`/${search}`} className="flex shrink-0 items-center gap-2.5">
        <IconCircle size={38} variant="gradient" className="bg-[linear-gradient(225deg,#3b82f6_14.6%,#2563eb_85.4%)] dark:bg-[linear-gradient(225deg,#8b7cf6_14.6%,#5b6cf0_85.4%)]">
          <Icon src={homeWhite} size={18} />
        </IconCircle>
        <span className="text-[17px] font-semibold text-ink sm:text-[19px]">Turn Gap Finder</span>
      </NavLink>
      <div className="hidden min-w-px flex-1 md:block" />
      {/* Phones: the tabs scroll sideways, with no visible scrollbar. Desktop: no clipping, so the sliding pill never shows one. */}
      <div className="order-last w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:order-none md:w-auto md:overflow-visible">
      <SegmentedTabs
        tone="primary"
        ariaLabel="Screens"
        options={TABS.map(({ key, label }) => ({ key, label }))}
        value={activeTab(pathname)}
        onChange={(key) => navigate(`${TABS.find((t) => t.key === key)!.to}${search}`)}
      />
      </div>
      <div className="min-w-px flex-1" />
      <div className="flex shrink-0 items-center gap-2.5">
        <ThemeToggle />
        <ProfileMenu />
      </div>
    </nav>
  );
}
