import type { Metadata } from "next";
import MarketPageShell from "@/components/MarketPageShell";
import { buildMarketMetadata, getCategory } from "@/lib/markets";

const category = getCategory("trending");

export const metadata: Metadata = buildMarketMetadata(category);

export default function TrendingPage() {
  return <MarketPageShell category={category} />;
}
