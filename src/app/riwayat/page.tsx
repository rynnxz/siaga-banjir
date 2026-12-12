import { getHistoryAnalytics } from "@/lib/server/historyData";
import { HistoryDashboard } from "@/components/history/HistoryDashboard";

export const dynamic = "force-dynamic";

export default async function RiwayatPage() {
  const initialData = await getHistoryAnalytics({ year: "all" });
  return <HistoryDashboard initialData={initialData} />;
}
