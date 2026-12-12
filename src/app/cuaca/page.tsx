import { WeatherDashboard } from "@/components/weather/WeatherDashboard";
import { getWeatherPayload } from "@/lib/server/weatherData";

export const dynamic = "force-dynamic";

export default async function CuacaPage() {
  const initialData = await getWeatherPayload("12.71.15.1001");
  return <WeatherDashboard initialData={initialData} />;
}
