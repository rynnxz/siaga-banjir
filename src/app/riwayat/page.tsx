import { getHistoryAnalytics } from "@/lib/server/historyData";
import { getGovDashboardData } from "@/lib/server/govDashboard";
import { loadCalibrationMetrics } from "@/lib/server/scoresData";
import { HistoryDashboard } from "@/components/history/HistoryDashboard";

export const dynamic = "force-dynamic";

interface RiwayatPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function RiwayatPage({ searchParams }: RiwayatPageProps) {
  const params = await searchParams;
  const [initialData, govData] = await Promise.all([
    getHistoryAnalytics({ year: "all" }),
    getGovDashboardData(),
  ]);
  const calibration = loadCalibrationMetrics();
  const initialTab =
    params.tab === "instansi"
      ? "instansi"
      : params.tab === "charts"
        ? "charts"
        : params.tab === "map"
          ? "map"
          : "all";

  return (
    <HistoryDashboard
      initialData={initialData}
      govData={govData}
      calibration={calibration}
      initialTab={initialTab}
    />
  );
}
