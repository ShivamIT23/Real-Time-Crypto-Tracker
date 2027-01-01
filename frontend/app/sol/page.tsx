import type { Metadata } from "next";
import MarketPageShell from "@/components/MarketPageShell";
import { buildMarketMetadata, getCategory } from "@/lib/markets";

const category = getCategory("sol");

export const metadata: Metadata = buildMarketMetadata(category);

export default function SolPage() {
  return <MarketPageShell category={category} />;
}
