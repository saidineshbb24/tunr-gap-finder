import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App as AntApp, ConfigProvider, theme } from "antd";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { useTheme } from "./hooks/useTheme";
import { colors } from "./theme/tokens";
import "./index.css";

// Properties, neighborhoods and baselines never change in a session, so default to a long staleTime (performance rule 3).
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5 * 60_000, refetchOnWindowFocus: false, retry: false } } });

const antTheme = {
  token: {
    fontFamily: '"Geist Variable", ui-sans-serif, system-ui, sans-serif',
    colorPrimary: colors.primary,
    colorText: colors.ink,
    colorTextSecondary: colors.muted,
    colorBorder: colors.line,
    colorBorderSecondary: colors.lineSoft,
    borderRadius: 12,
  },
  components: {
    Table: { headerBg: colors.well, headerColor: "#475569", headerBorderRadius: 14, rowHoverBg: "#f8fafc", borderColor: colors.lineSoft, cellPaddingBlock: 12, cellPaddingInline: 10, bodySortBg: "transparent", headerSortActiveBg: colors.well, headerSortHoverBg: colors.well, headerSplitColor: "transparent" },
    Skeleton: { gradientFromColor: "#eef1f5", gradientToColor: "#e2e8f0" },
  },
};

// Dark theme for antd (tables, menus, modals, tooltips): its dark algorithm plus the reference's dark surfaces.
// Keep in step with the .dark block in index.css.
const antDarkTheme = {
  algorithm: theme.darkAlgorithm,
  token: {
    ...antTheme.token,
    colorPrimary: "#5b7cfa",
    colorText: "#f1f3f9",
    colorTextSecondary: "#8a91a3",
    colorBorder: "#262a37",
    colorBorderSecondary: "#1f222e",
    colorBgContainer: "#151822",
    colorBgElevated: "#1a1d28",
    colorBgLayout: "#0b0d14",
  },
  components: {
    Table: { ...antTheme.components.Table, headerBg: "#1a1d28", headerColor: "#a9afbf", rowHoverBg: "#1a1d28", borderColor: "#1f222e", headerSortActiveBg: "#1a1d28", headerSortHoverBg: "#1a1d28" },
    Skeleton: { gradientFromColor: "#1a1d28", gradientToColor: "#262a37" },
  },
};

function ThemedApp() {
  const { mode } = useTheme();
  return (
    <ConfigProvider theme={mode === "dark" ? antDarkTheme : antTheme}>
      {/* component={false}: no wrapper div, so antd's ".ant-app a" link colour cannot override Tailwind text colours. */}
      <AntApp component={false}>
        <QueryClientProvider client={queryClient}>
          <App />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemedApp />
  </StrictMode>,
);
