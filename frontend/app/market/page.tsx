import type { Metadata } from "next";
import MarketPageShell from "@/components/MarketPageShell";
import { buildMarketMetadata, getCategory } from "@/lib/markets";

const category = getCategory("market");

export const metadata: Metadata = buildMarketMetadata(category);

export default function MarketPage() {
  return <MarketPageShell category={category} />;
}
