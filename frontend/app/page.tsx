import type { Metadata } from "next";
import MarketPageShell from "@/components/MarketPageShell";
import { buildMarketMetadata, getCategory } from "@/lib/markets";

const category = getCategory("main");

export const metadata: Metadata = buildMarketMetadata(category);

export default function HomePage() {
  return <MarketPageShell category={category} />;
}
