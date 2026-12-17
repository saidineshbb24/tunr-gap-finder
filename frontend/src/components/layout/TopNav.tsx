import { NavLink, useLocation, useNavigate } from "react-router-dom";
import bellButton from "@/assets/icons/bell-button.svg";
import homeWhite from "@/assets/icons/home-white.svg";
import { useFilterSearch } from "@/hooks/useFilters";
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

function activeTab(pathname: string): TabKey {
  const hit = TABS.find((t) => t.to !== "/" && pathname.startsWith(t.to));
  return hit?.key ?? "dashboard";
}

export function TopNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const search = useFilterSearch();
  return (
    <nav className="flex w-full items-center rounded-full bg-white py-3 pl-5 pr-3 shadow-card">
      <NavLink to={`/${search}`} className="flex shrink-0 items-center gap-2.5">
        <IconCircle size={38} variant="gradient" className="bg-[linear-gradient(225deg,#3b82f6_14.6%,#2563eb_85.4%)]">
          <Icon src={homeWhite} size={18} />
        </IconCircle>
        <span className="text-[19px] font-semibold text-ink">Turn Gap Finder</span>
      </NavLink>
      <div className="min-w-px flex-1" />
      <SegmentedTabs
        tone="primary"
        ariaLabel="Screens"
        options={TABS.map(({ key, label }) => ({ key, label }))}
        value={activeTab(pathname)}
        onChange={(key) => navigate(`${TABS.find((t) => t.key === key)!.to}${search}`)}
      />
      <div className="min-w-px flex-1" />
      <div className="flex shrink-0 items-center gap-2.5">
        <button type="button" aria-label="Notifications" className="cursor-pointer rounded-full">
          <Icon src={bellButton} size={42} />
        </button>
        <ProfileMenu />
      </div>
    </nav>
  );
}
