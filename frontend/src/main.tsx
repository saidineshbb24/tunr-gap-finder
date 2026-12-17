import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App as AntApp, ConfigProvider } from "antd";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConfigProvider theme={antTheme}>
      {/* component={false}: no wrapper div, so antd's ".ant-app a" link colour cannot override Tailwind text colours. */}
      <AntApp component={false}>
        <QueryClientProvider client={queryClient}>
          <App />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  </StrictMode>,
);
