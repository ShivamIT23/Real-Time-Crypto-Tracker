"use client";

import { useEffect, useMemo, useState } from "react";

export interface PricePoint {
  price: number;
  time: number;
}

export interface CoinSummary {
  coin: string;
  price: number;
  prevPrice: number;
  openPrice: number;
  deltaPct: number;
  tickDirection: "up" | "down" | "flat";
  high: number;
  low: number;
  series: PricePoint[];
}

interface CoinDetailViewProps {
  coin: CoinSummary;
  allCoins: CoinSummary[];
  categoryTitle: string;
  formatPrice: (price: number) => string;
  formatDeltaPct: (pct: number) => string;
  onBack: () => void;
  onSelectCoin: (coin: string) => void;
}

type ChartRange = "live" | "15m" | "1h" | "4h" | "1d";

interface Ticker24h {
  priceChange: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  quoteVolume: number;
}

const CHART_RANGES: { id: ChartRange; label: string }[] = [
  { id: "live", label: "Live (2s)" },
  { id: "15m", label: "15m" },
  { id: "1h", label: "1h" },
  { id: "4h", label: "4h" },
  { id: "1d", label: "1d" },
];

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatAxisTime(ts: number, range: ChartRange): string {
  const d = new Date(ts);
  if (range === "1d") {
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  }
  if (range === "live") {
    return formatTime(ts);
  }
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

function formatSignedPrice(
  diff: number,
  formatPrice: (p: number) => string,
): string {
  if (Math.abs(diff) < 1e-12) return "$0.00";
  const sign = diff > 0 ? "+" : "-";
  return `${sign}$${formatPrice(Math.abs(diff))}`;
}

export default function CoinDetailView({
  coin,
  allCoins,
  categoryTitle,
  formatPrice,
  formatDeltaPct,
  onBack,
  onSelectCoin,
}: CoinDetailViewProps) {
  const [range, setRange] = useState<ChartRange>("live");
  const [historyPoints, setHistoryPoints] = useState<PricePoint[]>([]);
  const [ticker24h, setTicker24h] = useState<Ticker24h | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const symbol = `${coin.coin.toUpperCase()}USDT`;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  // Fetch 24h summary + historical points when range !== "live"
  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const tickerPromise = fetch(
          `https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}`,
        );
        const klinesPromise =
          range !== "live"
            ? fetch(
                `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${range}&limit=60`,
              )
            : Promise.resolve(null);

        const [tickerRes, klinesRes] = await Promise.all([
          tickerPromise,
          klinesPromise,
        ]);

        if (!active) return;

        if (tickerRes.ok) {
          const t = (await tickerRes.json()) as Record<string, string>;
          setTicker24h({
            priceChange: Number(t.priceChange),
            priceChangePercent: Number(t.priceChangePercent),
            highPrice: Number(t.highPrice),
            lowPrice: Number(t.lowPrice),
            quoteVolume: Number(t.quoteVolume),
          });
        }

        if (klinesRes && klinesRes.ok) {
          const raw = (await klinesRes.json()) as unknown[][];
          setHistoryPoints(
            raw.map((k) => ({
              time: Number(k[0]),
              price: Number(k[4]),
            })),
          );
        }
      } catch {
        // Keep live WebSocket data if REST fails
      }
    };

    load();
    const timer = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [symbol, range]);

  // Build active chart points: Live uses real-time 2s WebSocket ticks; historical ranges append live price at the tip
  const points = useMemo(() => {
    if (range === "live") {
      return coin.series;
    }
    if (historyPoints.length === 0) return coin.series;
    const copy = [...historyPoints];
    copy[copy.length - 1] = {
      ...copy[copy.length - 1],
      price: coin.price,
    };
    return copy;
  }, [range, coin.series, coin.price, historyPoints]);

  const activeDeltaPct = ticker24h ? ticker24h.priceChangePercent : coin.deltaPct;
  const isUp = activeDeltaPct > 0.0001;
  const isDown = activeDeltaPct < -0.0001;

  const strokeColor = isUp
    ? "var(--color-up)"
    : isDown
      ? "var(--color-down)"
      : "var(--color-accent)";

  const badgeStyle = isUp
    ? "bg-[var(--color-up-soft)] text-[var(--color-up)]"
    : isDown
      ? "bg-[var(--color-down-soft)] text-[var(--color-down)]"
      : "bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]";

  const arrow =
    coin.tickDirection === "up"
      ? "▲"
      : coin.tickDirection === "down"
        ? "▼"
        : "•";

  // SVG chart dimensions
  const width = 760;
  const height = 290;
  const padTop = 20;
  const padBottom = 28;
  const padLeft = 10;
  const padRight = 10;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const baseline = points[0]?.price ?? coin.openPrice;
  const pricesOnly = points.map((p) => p.price);
  const minVal = Math.min(...pricesOnly, baseline);
  const maxVal = Math.max(...pricesOnly, baseline);
  const span = maxVal - minVal || minVal * 0.0005 || 1;

  const toX = (idx: number) =>
    points.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;
  const toY = (val: number) =>
    padTop + plotH - ((val - minVal) / span) * plotH;

  const lineCoords = points.map(
    (p, idx) => `${toX(idx).toFixed(1)},${toY(p.price).toFixed(1)}`,
  );
  const areaPath =
    points.length >= 2
      ? `M ${toX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} L ${lineCoords.join(" L ")} L ${toX(points.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < points.length
      ? hoverIdx
      : points.length - 1;
  const activePoint = points[activeIdx] ?? {
    price: coin.price,
    time: 0,
  };

  const high24 = ticker24h ? ticker24h.highPrice : coin.high;
  const low24 = ticker24h ? ticker24h.lowPrice : coin.low;
  const rangePct =
    high24 > low24
      ? Math.max(0, Math.min(100, ((coin.price - low24) / (high24 - low24)) * 100))
      : 50;

  const recentTicks = [...coin.series].reverse().slice(0, 8);

  return (
    <div className="mt-5 space-y-5">
      {/* Back + Pair Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onBack}
          className="control-btn inline-flex min-h-[38px] items-center gap-2 self-start rounded-lg px-3.5 text-xs font-medium"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M10 3.5L5.5 8L10 12.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>All {categoryTitle}</span>
        </button>

        <div
          role="navigation"
          aria-label="Switch pair"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {allCoins.map((item) => {
            const active = item.coin === coin.coin;
            return (
              <button
                key={item.coin}
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => {
                  setHoverIdx(null);
                  onSelectCoin(item.coin);
                }}
                className={`min-h-[34px] whitespace-nowrap rounded-lg border px-3 text-xs font-semibold uppercase tracking-wide transition-colors ${
                  active
                    ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]"
                    : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {item.coin}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Live Chart Card */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[var(--color-border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-semibold uppercase tracking-wide text-[var(--color-text-primary)] sm:text-2xl">
                {coin.coin}
              </h2>
              <span className="text-sm text-[var(--color-text-muted)]">
                / USDT
              </span>
              {range === "live" && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-up-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-up)]">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[var(--color-up)]"
                  />
                  Live
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)] sm:text-4xl">
                ${formatPrice(activePoint.price)}
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums ${badgeStyle}`}
              >
                <span aria-hidden="true">{arrow}</span>
                <span>
                  {activeDeltaPct >= 0 ? "+" : ""}
                  {activeDeltaPct.toFixed(2)}%
                </span>
                <span className="opacity-75">
                  {ticker24h ? "24h" : "session"}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            <div
              role="group"
              aria-label="Chart timeframe"
              className="inline-flex rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-0.5"
            >
              {CHART_RANGES.map((item) => {
                const active = item.id === range;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setHoverIdx(null);
                      setRange(item.id);
                    }}
                    className={`min-h-[32px] rounded-md px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <p className="font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
              {hoverIdx !== null ? "Point at " : "Updated "}
              <span className="text-[var(--color-text-secondary)]">
                {activePoint.time > 0 ? formatTime(activePoint.time) : "—"}
              </span>
            </p>
          </div>
        </div>

        {/* Clean Interactive Area + Line Chart */}
        <div className="mt-5">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-64 w-full select-none sm:h-80"
            role="img"
            aria-label={`${coin.coin.toUpperCase()} price chart`}
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              if (points.length < 2) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * width;
              const clamped = Math.max(
                padLeft,
                Math.min(padLeft + plotW, relX),
              );
              const idx = Math.round(
                ((clamped - padLeft) / plotW) * (points.length - 1),
              );
              setHoverIdx(idx);
            }}
          >
            <defs>
              <linearGradient id="simpleAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.25" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Subtle horizontal grid */}
            {[0, 0.33, 0.66, 1].map((t) => {
              const y = padTop + t * plotH;
              return (
                <line
                  key={t}
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="oklch(1 0 0 / 0.06)"
                  strokeWidth="1"
                />
              );
            })}

            {/* Start-of-window dashed reference */}
            <line
              x1={padLeft}
              y1={toY(baseline)}
              x2={padLeft + plotW}
              y2={toY(baseline)}
              stroke="oklch(1 0 0 / 0.18)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />

            {areaPath && <path d={areaPath} fill="url(#simpleAreaGrad)" />}
            {points.length >= 2 && (
              <polyline
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={lineCoords.join(" ")}
              />
            )}

            {/* Crosshair & Active Point */}
            <line
              x1={toX(activeIdx)}
              y1={padTop}
              x2={toX(activeIdx)}
              y2={padTop + plotH}
              stroke="oklch(1 0 0 / 0.18)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={toX(activeIdx)}
              cy={toY(activePoint.price)}
              r="5.5"
              fill={strokeColor}
              stroke="var(--color-bg-surface)"
              strokeWidth="2.5"
            />
          </svg>

          <div className="mt-2 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span className="font-mono tabular-nums">
              {points[0] ? formatAxisTime(points[0].time, range) : ""}
            </span>
            <span className="tabular-nums">
              {range === "live"
                ? `${points.length} live ticks (updates every 2s)`
                : `Binance ${range} candles · live tip`}
            </span>
            <span className="font-mono tabular-nums">
              {points[points.length - 1]
                ? formatAxisTime(points[points.length - 1].time, range)
                : ""}
            </span>
          </div>
        </div>
      </section>

      {/* Clean 2-Column Summary: Easy-to-Read Stats + Recent Live Ticks */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="surface-card rounded-2xl p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Market Summary
          </h3>

          {/* Visual 24h Price Range Bar */}
          <div className="mt-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-text-muted)]">
                24h Low{" "}
                <span className="font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
                  ${formatPrice(low24)}
                </span>
              </span>
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                24h Price Range
              </span>
              <span className="text-[var(--color-text-muted)]">
                24h High{" "}
                <span className="font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
                  ${formatPrice(high24)}
                </span>
              </span>
            </div>
            <div className="relative mt-2.5 h-2 w-full rounded-full bg-[var(--color-bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--color-accent)]"
                style={{ width: `${rangePct}%` }}
              />
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                24h Volume
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                {ticker24h ? formatCompact(ticker24h.quoteVolume) : "—"}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Session Open
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                ${formatPrice(coin.openPrice)}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Session Change
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                {formatDeltaPct(coin.deltaPct)}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Last Tick
              </dt>
              <dd className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                {formatSignedPrice(coin.price - coin.prevPrice, formatPrice)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="surface-card rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Recent Live Ticks
          </h3>
          <ul className="mt-3 divide-y divide-[var(--color-border-subtle)] text-xs">
            {recentTicks.map((pt, idx) => {
              const prevPt = recentTicks[idx + 1];
              const diff = prevPt ? pt.price - prevPt.price : 0;
              const diffTone =
                diff > 0
                  ? "text-[var(--color-up)]"
                  : diff < 0
                    ? "text-[var(--color-down)]"
                    : "text-[var(--color-text-muted)]";

              return (
                <li
                  key={`${pt.time}-${idx}`}
                  className="flex items-center justify-between py-2 tabular-nums"
                >
                  <span className="font-mono text-[var(--color-text-muted)]">
                    {formatTime(pt.time)}
                  </span>
                  <span className="font-mono font-medium text-[var(--color-text-primary)]">
                    ${formatPrice(pt.price)}
                  </span>
                  <span className={`font-mono ${diffTone}`}>
                    {prevPt ? formatSignedPrice(diff, formatPrice) : "—"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
