import { NavLink, useLocation, useNavigate } from "react-router-dom";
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
    <nav className="flex w-full flex-wrap items-center gap-y-3 rounded-[28px] bg-white py-3 pl-4 pr-3 shadow-card md:flex-nowrap md:rounded-full md:pl-5">
      <NavLink to={`/${search}`} className="flex shrink-0 items-center gap-2.5">
        <IconCircle size={38} variant="gradient" className="bg-[linear-gradient(225deg,#3b82f6_14.6%,#2563eb_85.4%)]">
          <Icon src={homeWhite} size={18} />
        </IconCircle>
        <span className="text-[17px] font-semibold text-ink sm:text-[19px]">Turn Gap Finder</span>
      </NavLink>
      <div className="hidden min-w-px flex-1 md:block" />
      <div className="order-last w-full overflow-x-auto md:order-none md:w-auto">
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
        <ProfileMenu />
      </div>
    </nav>
  );
}
