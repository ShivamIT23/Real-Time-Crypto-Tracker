"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Select, { type StylesConfig } from "react-select";
import { toast } from "sonner";
import CoinDetailView, {
  type CoinSummary,
  type PricePoint,
} from "./CoinDetailView";

import type { InitialHistoryPayload } from "@/lib/markets";

interface CryptoDashboardProps {
  endpoint: string;
  title: string;
  initialData?: InitialHistoryPayload | null;
}

type ConnectionStatus = "connecting" | "connected" | "disconnected";
type SortMode = "default" | "price-desc" | "change-desc" | "alpha";
type ViewMode = "grid" | "table";

interface SortOption {
  value: SortMode;
  label: string;
}

const SORT_OPTIONS: SortOption[] = [
  { value: "default", label: "Sort: Feed order" },
  { value: "price-desc", label: "Sort: Highest price" },
  { value: "change-desc", label: "Sort: Session %" },
  { value: "alpha", label: "Sort: Ticker A–Z" },
];

const SORT_SELECT_STYLES: StylesConfig<SortOption, false> = {
  control: (base, state) => ({
    ...base,
    minHeight: 40,
    minWidth: 184,
    backgroundColor: "var(--color-bg-surface)",
    borderColor: state.isFocused
      ? "var(--color-accent)"
      : "var(--color-border-subtle)",
    borderRadius: 8,
    boxShadow: state.isFocused ? "0 0 0 1px var(--color-accent)" : "none",
    fontSize: "0.875rem",
    cursor: "pointer",
    "&:hover": {
      borderColor: state.isFocused
        ? "var(--color-accent)"
        : "var(--color-border-strong)",
    },
  }),
  singleValue: (base) => ({
    ...base,
    color: "var(--color-text-secondary)",
  }),
  menu: (base) => ({
    ...base,
    backgroundColor: "var(--color-bg-surface)",
    border: "1px solid var(--color-border-strong)",
    borderRadius: 10,
    boxShadow: "0 12px 28px -8px oklch(0 0 0 / 0.65)",
    overflow: "hidden",
    zIndex: 30,
  }),
  menuList: (base) => ({
    ...base,
    padding: 4,
  }),
  option: (base, state) => ({
    ...base,
    borderRadius: 6,
    fontSize: "0.8125rem",
    cursor: "pointer",
    backgroundColor: state.isSelected
      ? "var(--color-bg-subtle)"
      : state.isFocused
        ? "var(--color-bg-surface-hover)"
        : "transparent",
    color: state.isSelected
      ? "var(--color-text-primary)"
      : "var(--color-text-secondary)",
  }),
  indicatorSeparator: () => ({ display: "none" }),
  dropdownIndicator: (base) => ({
    ...base,
    color: "var(--color-text-muted)",
    paddingInline: 8,
  }),
};

interface FeedState {
  prices: Record<string, number>;
  prevPrices: Record<string, number>;
  openPrices: Record<string, number>;
  highPrices: Record<string, number>;
  lowPrices: Record<string, number>;
  history: Record<string, PricePoint[]>;
  lastUpdated: number | null;
}

const INITIAL_FEED: FeedState = {
  prices: {},
  prevPrices: {},
  openPrices: {},
  highPrices: {},
  lowPrices: {},
  history: {},
  lastUpdated: null,
};

const MAX_HISTORY_POINTS = 600;
const HISTORY_RETENTION_MS = 20 * 60 * 1000;

function formatPrice(price: number): string {
  if (price >= 1000) {
    return price.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (price >= 1) {
    return price.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }
  if (price >= 0.01) {
    return price.toLocaleString("en-US", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 5,
    });
  }
  return price.toLocaleString("en-US", {
    minimumFractionDigits: 6,
    maximumFractionDigits: 8,
  });
}

function formatDeltaPct(pct: number): string {
  const abs = Math.abs(pct).toFixed(2);
  if (pct > 0.0001) return `+${abs}%`;
  if (pct < -0.0001) return `-${abs}%`;
  return "0.00%";
}

function Sparkline({
  points,
  tone,
}: {
  points: PricePoint[];
  tone: "up" | "down" | "flat";
}) {
  const colorClass =
    tone === "up"
      ? "text-[var(--color-up)]"
      : tone === "down"
        ? "text-[var(--color-down)]"
        : "text-[var(--color-text-muted)]";

  if (points.length < 2) {
    return (
      <svg
        viewBox="0 0 120 32"
        className={`h-8 w-full ${colorClass}`}
        aria-hidden="true"
      >
        <line
          x1="0"
          y1="16"
          x2="120"
          y2="16"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="3 3"
          opacity="0.45"
        />
      </svg>
    );
  }

  const values = points.map((p) => p.price);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((value, idx) => {
    const x = (idx / (values.length - 1)) * 120;
    const y = 28 - ((value - min) / span) * 24;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg
      viewBox="0 0 120 32"
      className={`h-8 w-full ${colorClass}`}
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(" ")}
      />
    </svg>
  );
}

export default function CryptoDashboard({
  endpoint,
  title,
  initialData,
}: CryptoDashboardProps) {
  const [feed, setFeed] = useState<FeedState>(() => {
    if (initialData && initialData.prices) {
      return {
        prices: initialData.prices ?? {},
        prevPrices: initialData.prices ?? {},
        openPrices: initialData.open ?? initialData.prices ?? {},
        highPrices: initialData.high ?? initialData.prices ?? {},
        lowPrices: initialData.low ?? initialData.prices ?? {},
        history: initialData.history ?? {},
        lastUpdated: null,
      };
    }
    return INITIAL_FEED;
  });
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [paused, setPaused] = useState(false);
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("default");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [selectedCoin, setSelectedCoin] = useState<string | null>(null);

  const pausedRef = useRef(paused);
  const wasDisconnectedRef = useRef(false);
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

    const wsBaseUrl =
      process.env.NEXT_PUBLIC_WS_URL ??
      (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1"
        ? "ws://localhost:8080"
        : "wss://real-time-api.shivam-gupta.in");

    const apiBaseUrl = wsBaseUrl.replace(/^ws(s?):\/\//, "http$1://");
    const groupSlug = endpoint.replace(/^\/ws/, "") || "/main";

    fetch(`${apiBaseUrl}/api/history${groupSlug}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          snapshot: {
            prices?: Record<string, number>;
            open?: Record<string, number>;
            high?: Record<string, number>;
            low?: Record<string, number>;
            history?: Record<string, PricePoint[]>;
          } | null,
        ) => {
          if (cancelled || !snapshot || !snapshot.prices) return;
          setFeed((prev) => {
            if (Object.keys(prev.prices).length > 0) return prev;
            return {
              prices: snapshot.prices ?? {},
              prevPrices: snapshot.prices ?? {},
              openPrices: snapshot.open ?? snapshot.prices ?? {},
              highPrices: snapshot.high ?? snapshot.prices ?? {},
              lowPrices: snapshot.low ?? snapshot.prices ?? {},
              history: snapshot.history ?? {},
              lastUpdated: Date.now(),
            };
          });
        },
      )
      .catch(() => {
        // WebSocket will still populate live prices
      });

    const connect = () => {
      if (cancelled) return;
      const socket = new WebSocket(`${wsBaseUrl}${endpoint}`);
      ws.current = socket;

      socket.onopen = () => {
        if (cancelled) return;
        setStatus("connected");
        if (wasDisconnectedRef.current) {
          wasDisconnectedRef.current = false;
          toast.success("Reconnected to live feed", { id: "ws-status" });
        }
      };

      socket.onclose = () => {
        if (cancelled) return;
        setStatus("disconnected");
        if (!wasDisconnectedRef.current) {
          wasDisconnectedRef.current = true;
          toast.warning("Connection lost. Reconnecting…", { id: "ws-status" });
        }
        reconnectTimer = setTimeout(connect, 3000);
      };

      socket.onmessage = (event) => {
        if (pausedRef.current) return;
        try {
          const incoming = JSON.parse(event.data) as Record<string, number>;
          setFeed((prev) => {
            const nextPrices = { ...prev.prices, ...incoming };
            const nextOpen = { ...prev.openPrices };
            const nextHigh = { ...prev.highPrices };
            const nextLow = { ...prev.lowPrices };
            const nextHistory = { ...prev.history };

            const now = Date.now();
            const cutoff = now - HISTORY_RETENTION_MS;
            for (const [coin, price] of Object.entries(incoming)) {
              if (typeof price !== "number" || !Number.isFinite(price)) continue;
              if (nextOpen[coin] === undefined) nextOpen[coin] = price;
              nextHigh[coin] =
                nextHigh[coin] === undefined
                  ? price
                  : Math.max(nextHigh[coin], price);
              nextLow[coin] =
                nextLow[coin] === undefined
                  ? price
                  : Math.min(nextLow[coin], price);
              const series = (nextHistory[coin] ?? []).filter(
                (pt) => pt.time >= cutoff,
              );
              nextHistory[coin] = [...series, { price, time: now }].slice(
                -MAX_HISTORY_POINTS,
              );
            }

            return {
              prices: nextPrices,
              prevPrices: prev.prices,
              openPrices: nextOpen,
              highPrices: nextHigh,
              lowPrices: nextLow,
              history: nextHistory,
              lastUpdated: Date.now(),
            };
          });
        } catch {
          // Ignore malformed frames
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws.current) ws.current.close();
    };
  }, [endpoint]);

  const rows = useMemo<CoinSummary[]>(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const entries = Object.entries(feed.prices)
      .filter(([coin]) =>
        normalizedQuery ? coin.toLowerCase().includes(normalizedQuery) : true,
      )
      .map(([coin, price]) => {
        const prevPrice = feed.prevPrices[coin] ?? price;
        const openPrice = feed.openPrices[coin] ?? price;
        const deltaPct =
          openPrice > 0 ? ((price - openPrice) / openPrice) * 100 : 0;
        const tickDirection: "up" | "down" | "flat" =
          feed.prevPrices[coin] === undefined || price === prevPrice
            ? "flat"
            : price > prevPrice
              ? "up"
              : "down";

        return {
          coin,
          price,
          prevPrice,
          openPrice,
          deltaPct,
          tickDirection,
          high: feed.highPrices[coin] ?? price,
          low: feed.lowPrices[coin] ?? price,
          series: feed.history[coin] ?? [{ price, time: feed.lastUpdated ?? 0 }],
        };
      });

    if (sortMode === "price-desc") {
      entries.sort((a, b) => b.price - a.price);
    } else if (sortMode === "change-desc") {
      entries.sort((a, b) => b.deltaPct - a.deltaPct);
    } else if (sortMode === "alpha") {
      entries.sort((a, b) => a.coin.localeCompare(b.coin));
    }

    return entries;
  }, [feed, query, sortMode]);

  const allCoins = useMemo<CoinSummary[]>(() => {
    return Object.entries(feed.prices).map(([coin, price]) => {
      const prevPrice = feed.prevPrices[coin] ?? price;
      const openPrice = feed.openPrices[coin] ?? price;
      const deltaPct =
        openPrice > 0 ? ((price - openPrice) / openPrice) * 100 : 0;
      const tickDirection: "up" | "down" | "flat" =
        feed.prevPrices[coin] === undefined || price === prevPrice
          ? "flat"
          : price > prevPrice
            ? "up"
            : "down";
      return {
        coin,
        price,
        prevPrice,
        openPrice,
        deltaPct,
        tickDirection,
        high: feed.highPrices[coin] ?? price,
        low: feed.lowPrices[coin] ?? price,
        series: feed.history[coin] ?? [{ price, time: feed.lastUpdated ?? 0 }],
      };
    });
  }, [feed]);

  const activeCoin = selectedCoin
    ? allCoins.find((c) => c.coin === selectedCoin) ?? null
    : null;

  const totalAssets = Object.keys(feed.prices).length;

  const statusMeta = paused
    ? {
        label: "Paused",
        dot: "bg-[var(--color-text-muted)]",
      }
    : status === "connected"
      ? {
          label: "Live · 2s",
          dot: "bg-[var(--color-up)]",
        }
      : status === "connecting"
        ? {
            label: "Connecting",
            dot: "bg-[var(--color-accent)]",
          }
        : {
            label: "Reconnecting",
            dot: "bg-[var(--color-down)]",
          };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[var(--color-border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--color-text-primary)] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Spot USDT trade feed ·{" "}
            <span className="tabular-nums font-medium text-[var(--color-text-primary)]">
              {totalAssets}
            </span>{" "}
            {totalAssets === 1 ? "pair" : "pairs"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="status"
            aria-live="polite"
            className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-secondary)]"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${statusMeta.dot}`}
            />
            <span>{statusMeta.label}</span>
          </div>

          <button
            type="button"
            aria-pressed={paused}
            onClick={() => {
              const next = !paused;
              setPaused(next);
              toast(next ? "Feed paused" : "Feed resumed", { id: "feed-pause" });
            }}
            className="control-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium"
          >
            {paused ? (
              <>
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M4 3.2v9.6l8-4.8-8-4.8z" />
                </svg>
                <span>Resume</span>
              </>
            ) : (
              <>
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <rect x="3.5" y="3" width="3" height="10" rx="0.75" />
                  <rect x="9.5" y="3" width="3" height="10" rx="0.75" />
                </svg>
                <span>Pause</span>
              </>
            )}
          </button>
        </div>
      </div>

      {activeCoin ? (
        <CoinDetailView
          coin={activeCoin}
          allCoins={allCoins}
          categoryTitle={title}
          formatPrice={formatPrice}
          formatDeltaPct={formatDeltaPct}
          onBack={() => setSelectedCoin(null)}
          onSelectCoin={(coin) => setSelectedCoin(coin)}
        />
      ) : (
        <>
          {/* Filter, Sort & View Controls */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <label htmlFor="pair-search" className="sr-only">
            Filter pairs by ticker
          </label>
          <svg
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--color-text-muted)]"
          >
            <circle
              cx="7"
              cy="7"
              r="4.75"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="M10.5 10.5L13.5 13.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <input
            id="pair-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter ticker (e.g. BTC, SOL)"
            className="min-h-[40px] w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] pr-3 pl-9 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select<SortOption, false>
            instanceId="sort-select"
            inputId="sort-select"
            aria-label="Sort pairs"
            isSearchable={false}
            options={SORT_OPTIONS}
            value={SORT_OPTIONS.find((opt) => opt.value === sortMode) ?? SORT_OPTIONS[0]}
            onChange={(opt) => {
              if (opt) setSortMode(opt.value);
            }}
            styles={SORT_SELECT_STYLES}
          />

          <div
            role="group"
            aria-label="Layout view"
            className="inline-flex rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
              className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors ${
                viewMode === "grid"
                  ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                  : "text-[var(--color-text-secondary)]"
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "table"}
              onClick={() => setViewMode("table")}
              className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors ${
                viewMode === "table"
                  ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                  : "text-[var(--color-text-secondary)]"
              }`}
            >
              Table
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="mt-5">
        {totalAssets === 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="surface-card flex h-[152px] flex-col justify-between rounded-2xl p-5"
              >
                <div className="flex items-center justify-between">
                  <div className="h-4 w-16 rounded bg-[var(--color-bg-subtle)]" />
                  <div className="h-5 w-14 rounded bg-[var(--color-bg-subtle)]" />
                </div>
                <div className="h-8 w-36 rounded bg-[var(--color-bg-subtle)]" />
                <div className="h-4 w-full rounded bg-[var(--color-bg-subtle)]" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="surface-card rounded-2xl px-6 py-12 text-center">
            <p className="text-sm font-medium text-[var(--color-text-primary)]">
              No pairs match “{query}”
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="control-btn mt-3 inline-flex min-h-[36px] items-center rounded-lg px-3.5 text-xs font-medium"
            >
              Clear filter
            </button>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((item) => {
              const trendTone: "up" | "down" | "flat" =
                item.deltaPct > 0.0001
                  ? "up"
                  : item.deltaPct < -0.0001
                    ? "down"
                    : item.tickDirection;

              const badgeStyle =
                trendTone === "up"
                  ? "bg-[var(--color-up-soft)] text-[var(--color-up)]"
                  : trendTone === "down"
                    ? "bg-[var(--color-down-soft)] text-[var(--color-down)]"
                    : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]";

              const arrow =
                item.tickDirection === "up"
                  ? "▲"
                  : item.tickDirection === "down"
                    ? "▼"
                    : "•";

              return (
                <button
                  key={item.coin}
                  type="button"
                  onClick={() => setSelectedCoin(item.coin)}
                  className="surface-card flex w-full cursor-pointer flex-col justify-between gap-4 rounded-2xl p-5 text-left"
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--color-text-primary)]">
                          {item.coin}
                        </h2>
                        <span className="text-xs text-[var(--color-text-muted)]">
                          / USDT
                        </span>
                      </div>
                      <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)]">
                        ${formatPrice(item.price)}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-xs font-medium tabular-nums ${badgeStyle}`}
                    >
                      <span aria-hidden="true">{arrow}</span>
                      <span>{formatDeltaPct(item.deltaPct)}</span>
                    </span>
                  </div>

                  <Sparkline points={item.series} tone={trendTone} />

                  <div className="flex w-full items-center justify-between border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-muted)]">
                    <span className="tabular-nums">
                      L{" "}
                      <span className="font-mono text-[var(--color-text-secondary)]">
                        ${formatPrice(item.low)}
                      </span>
                    </span>
                    <span className="tabular-nums">
                      H{" "}
                      <span className="font-mono text-[var(--color-text-secondary)]">
                        ${formatPrice(item.high)}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="surface-card overflow-x-auto rounded-2xl">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] text-xs font-medium text-[var(--color-text-muted)]">
                  <th scope="col" className="px-5 py-3.5">
                    Pair
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    Last Price
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    Session %
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    Session Low
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Session High
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {rows.map((item) => {
                  const deltaColor =
                    item.deltaPct > 0.0001
                      ? "text-[var(--color-up)]"
                      : item.deltaPct < -0.0001
                        ? "text-[var(--color-down)]"
                        : "text-[var(--color-text-secondary)]";
                  const arrow =
                    item.tickDirection === "up"
                      ? "▲"
                      : item.tickDirection === "down"
                        ? "▼"
                        : "•";

                  return (
                    <tr
                      key={item.coin}
                      onClick={() => setSelectedCoin(item.coin)}
                      className="cursor-pointer transition-colors hover:bg-[var(--color-bg-surface-hover)]"
                    >
                      <td className="px-5 py-3.5 font-medium text-[var(--color-text-primary)]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCoin(item.coin);
                          }}
                          className="text-left font-medium text-[var(--color-text-primary)]"
                        >
                          <span className="uppercase">{item.coin}</span>{" "}
                          <span className="text-xs font-normal text-[var(--color-text-muted)]">
                            / USDT
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
                        ${formatPrice(item.price)}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums ${deltaColor}`}
                      >
                        <span aria-hidden="true" className="mr-1">
                          {arrow}
                        </span>
                        {formatDeltaPct(item.deltaPct)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--color-text-secondary)]">
                        ${formatPrice(item.low)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--color-text-secondary)]">
                        ${formatPrice(item.high)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
