import type { Metadata } from "next";

export interface MarketCategory {
  slug: "main" | "market" | "eth" | "sol" | "trending";
  href: string;
  endpoint: string;
  navLabel: string;
  title: string;
  seoTitle: string;
  description: string;
  coins: string[];
}

export const SITE_URL = "https://real-time-crypto.shivam-gupta.in";
export const API_URL = "https://real-time-api.shivam-gupta.in";

export const MARKET_CATEGORIES: MarketCategory[] = [
  {
    slug: "main",
    href: "/",
    endpoint: "/ws/main",
    navLabel: "Core",
    title: "Core Assets",
    seoTitle: "Live Crypto Prices (BTC, ETH, SOL, BNB, XRP)",
    description:
      "Track real-time spot prices for top cryptocurrencies including Bitcoin (BTC), Ethereum (ETH), Solana (SOL), BNB, XRP, ADA, DOGE, TRX, DOT, and LTC with live 2-second updates.",
    coins: ["BTC", "ETH", "SOL", "BNB", "XRP", "ADA", "DOGE", "TRX", "DOT", "LTC"],
  },
  {
    slug: "market",
    href: "/market",
    endpoint: "/ws/market",
    navLabel: "L1 Market",
    title: "Layer 1 Market",
    seoTitle: "Layer 1 Altcoin Live Prices (AVAX, SUI, NEAR, APT, ATOM)",
    description:
      "Live Layer 1 blockchain token prices for Avalanche (AVAX), NEAR, Cosmos (ATOM), Sui (SUI), Aptos (APT), Fantom (FTM), Algorand (ALGO), Hedera (HBAR), ICP, and VeChain (VET).",
    coins: ["AVAX", "NEAR", "ATOM", "SUI", "APT", "FTM", "ALGO", "HBAR", "ICP", "VET"],
  },
  {
    slug: "eth",
    href: "/eth",
    endpoint: "/ws/eth",
    navLabel: "ETH DeFi",
    title: "Ethereum Ecosystem & DeFi",
    seoTitle: "Ethereum DeFi & L2 Token Live Prices (LINK, UNI, ARB, OP, AAVE)",
    description:
      "Real-time Ethereum ecosystem and DeFi token tracker covering Chainlink (LINK), Uniswap (UNI), Polygon (POL), Arbitrum (ARB), Optimism (OP), Lido (LDO), Aave (AAVE), Maker (MKR), PEPE, and SHIB.",
    coins: ["LINK", "UNI", "POL", "PEPE", "SHIB", "ARB", "OP", "LDO", "AAVE", "MKR"],
  },
  {
    slug: "sol",
    href: "/sol",
    endpoint: "/ws/sol",
    navLabel: "SOL Ecosystem",
    title: "Solana Ecosystem",
    seoTitle: "Solana Ecosystem Live Prices (JUP, PYTH, RENDER, BONK, WIF, RAY)",
    description:
      "Live Solana ecosystem token prices including Jupiter (JUP), Pyth (PYTH), Render (RENDER), Bonk (BONK), dogwifhat (WIF), Raydium (RAY), Jito (JTO), POPCAT, and Tensor (TNSR).",
    coins: ["JUP", "PYTH", "RENDER", "BONK", "WIF", "RAY", "JTO", "POPCAT", "TNSR"],
  },
  {
    slug: "trending",
    href: "/trending",
    endpoint: "/ws/trending",
    navLabel: "AI & Trending",
    title: "AI & Trending Tokens",
    seoTitle: "AI & Trending Crypto Live Prices (TAO, FET, FLOKI, TURBO, BOME)",
    description:
      "Track live prices for AI and trending cryptocurrencies including Bittensor (TAO), Fetch.ai (FET), FLOKI, TURBO, BOME, MEW, BRETT, MOG, and NEIRO.",
    coins: ["FET", "TAO", "FLOKI", "TURBO", "BOME", "MEW", "BRETT", "MOG", "NEIRO"],
  },
];

export function getCategory(slug: MarketCategory["slug"]): MarketCategory {
  return MARKET_CATEGORIES.find((c) => c.slug === slug) ?? MARKET_CATEGORIES[0];
}

export interface InitialHistoryPayload {
  prices?: Record<string, number>;
  open?: Record<string, number>;
  high?: Record<string, number>;
  low?: Record<string, number>;
  history?: Record<string, { price: number; time: number }[]>;
}

export async function fetchInitialHistory(
  slug: MarketCategory["slug"],
): Promise<InitialHistoryPayload | null> {
  try {
    const res = await fetch(`${API_URL}/api/history/${slug}`, {
      next: { revalidate: 10 },
    });
    if (!res.ok) return null;
    return (await res.json()) as InitialHistoryPayload;
  } catch {
    return null;
  }
}

export function buildMarketMetadata(category: MarketCategory): Metadata {
  const canonicalUrl = `${SITE_URL}${category.href === "/" ? "" : category.href}`;
  return {
    title: category.seoTitle,
    description: category.description,
    keywords: [
      "real-time crypto tracker",
      "live crypto prices",
      ...category.coins.map((c) => `${c} price`),
      category.title,
    ],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "website",
      url: canonicalUrl,
      title: category.seoTitle,
      description: category.description,
      siteName: "CryptoTape — Real-Time Crypto Tracker",
    },
    twitter: {
      card: "summary_large_image",
      title: category.seoTitle,
      description: category.description,
    },
  };
}
