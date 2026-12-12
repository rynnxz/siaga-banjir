import { GovDashboard } from "@/components/gov/GovDashboard";
import { getGovDashboardData } from "@/lib/server/govDashboard";

export const dynamic = "force-dynamic";

export default async function PemerintahPage() {
  const data = await getGovDashboardData();
  return <GovDashboard data={data} />;
}
