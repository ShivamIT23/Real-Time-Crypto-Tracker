import type { Metadata } from "next";
import MarketPageShell from "@/components/MarketPageShell";
import { buildMarketMetadata, getCategory } from "@/lib/markets";

const category = getCategory("eth");

export const metadata: Metadata = buildMarketMetadata(category);

export default function EthPage() {
  return <MarketPageShell category={category} />;
}
