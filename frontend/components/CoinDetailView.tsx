"use client";

import { useEffect, useState } from "react";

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

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatSignedPrice(diff: number, formatPrice: (p: number) => string): string {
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
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const points = coin.series;
  const sessionDiff = coin.price - coin.openPrice;
  const tickDiff = coin.price - coin.prevPrice;
  const spread = coin.high - coin.low;
  const spreadPct = coin.low > 0 ? (spread / coin.low) * 100 : 0;

  const isUp = coin.deltaPct > 0.0001;
  const isDown = coin.deltaPct < -0.0001;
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

  // SVG chart geometry
  const width = 760;
  const height = 280;
  const padTop = 20;
  const padBottom = 28;
  const padLeft = 12;
  const padRight = 12;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const pricesOnly = points.map((p) => p.price);
  const minVal = Math.min(...pricesOnly, coin.openPrice);
  const maxVal = Math.max(...pricesOnly, coin.openPrice);
  const range = maxVal - minVal || minVal * 0.001 || 1;

  const toX = (idx: number) =>
    points.length <= 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;
  const toY = (val: number) =>
    padTop + plotH - ((val - minVal) / range) * plotH;

  const lineCoords = points.map(
    (p, idx) => `${toX(idx).toFixed(1)},${toY(p.price).toFixed(1)}`,
  );
  const areaPath =
    points.length >= 2
      ? `M ${toX(0).toFixed(1)},${(padTop + plotH).toFixed(1)} L ${lineCoords.join(" L ")} L ${toX(points.length - 1).toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  const openY = toY(coin.openPrice);
  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < points.length
      ? hoverIdx
      : points.length - 1;
  const activePoint = points[activeIdx];
  const activeX = toX(activeIdx);
  const activeY = toY(activePoint.price);

  const recentTicks = [...points].reverse().slice(0, 10);

  return (
    <div className="mt-5 space-y-5">
      {/* Top bar: Back + quick pair switcher */}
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

      {/* Big Chart Card */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[var(--color-border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-baseline gap-2">
              <h2 className="text-xl font-semibold uppercase tracking-wide text-[var(--color-text-primary)] sm:text-2xl">
                {coin.coin}
              </h2>
              <span className="text-sm text-[var(--color-text-muted)]">
                / USDT · Binance Spot
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-[var(--color-text-primary)] sm:text-4xl">
                ${formatPrice(activePoint.price)}
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums ${badgeStyle}`}
              >
                <span aria-hidden="true">{arrow}</span>
                <span>{formatDeltaPct(coin.deltaPct)}</span>
                <span className="opacity-80">
                  ({formatSignedPrice(sessionDiff, formatPrice)})
                </span>
              </span>
            </div>
          </div>

          <div className="text-left text-xs text-[var(--color-text-muted)] sm:text-right">
            <p className="tabular-nums">
              {hoverIdx !== null ? "Inspected tick" : "Latest tick"} ·{" "}
              <span className="font-mono text-[var(--color-text-secondary)]">
                {formatTime(activePoint.time)}
              </span>
            </p>
            <p className="mt-1 tabular-nums">
              {points.length} {points.length === 1 ? "sample" : "samples"} in
              session (2s interval)
            </p>
          </div>
        </div>

        {/* Large Interactive SVG Chart */}
        <div className="mt-5">
          <div className="relative">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-64 w-full select-none sm:h-80"
              role="img"
              aria-label={`${coin.coin.toUpperCase()} live price chart`}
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
                <linearGradient id="coinAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity="0.26" />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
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

              {/* Session open dashed baseline */}
              <line
                x1={padLeft}
                y1={openY}
                x2={padLeft + plotW}
                y2={openY}
                stroke="oklch(1 0 0 / 0.2)"
                strokeWidth="1"
                strokeDasharray="4 4"
              />

              {/* Area + Line */}
              {areaPath && <path d={areaPath} fill="url(#coinAreaGrad)" />}
              {points.length >= 2 && (
                <polyline
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={lineCoords.join(" ")}
                />
              )}

              {/* Crosshair */}
              <line
                x1={activeX}
                y1={padTop}
                x2={activeX}
                y2={padTop + plotH}
                stroke="oklch(1 0 0 / 0.18)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeX}
                cy={activeY}
                r="5"
                fill={strokeColor}
                stroke="var(--color-bg-surface)"
                strokeWidth="2"
              />
            </svg>
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
            <span className="font-mono tabular-nums">
              {points[0] ? formatTime(points[0].time) : ""}
            </span>
            <span>Dashed line = Session Open (${formatPrice(coin.openPrice)})</span>
            <span className="font-mono tabular-nums">
              {points[points.length - 1]
                ? formatTime(points[points.length - 1].time)
                : ""}
            </span>
          </div>
        </div>
      </section>

      {/* Detailed Stats + Recent Ticks */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="surface-card rounded-2xl p-5 lg:col-span-2">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Session Statistics
          </h3>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Session Open
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--color-text-primary)]">
                ${formatPrice(coin.openPrice)}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Session High
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--color-up)]">
                ${formatPrice(coin.high)}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Session Low
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--color-down)]">
                ${formatPrice(coin.low)}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                High–Low Spread
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--color-text-primary)]">
                ${formatPrice(spread)}{" "}
                <span className="text-xs font-normal text-[var(--color-text-muted)]">
                  ({spreadPct.toFixed(2)}%)
                </span>
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Last Tick Delta
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--color-text-primary)]">
                {formatSignedPrice(tickDiff, formatPrice)}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3.5">
              <dt className="text-xs text-[var(--color-text-muted)]">
                Session Change
              </dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--color-text-primary)]">
                {formatDeltaPct(coin.deltaPct)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="surface-card rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Recent Ticks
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
