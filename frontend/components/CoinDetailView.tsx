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

type Timeframe = "1m" | "5m" | "15m" | "1h" | "4h" | "1d" | "1w";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface DepthLevel {
  price: number;
  qty: number;
  total: number;
}

interface TradeItem {
  id: number;
  price: number;
  qty: number;
  time: number;
  isBuyerMaker: boolean;
}

interface Ticker24h {
  priceChange: number;
  priceChangePercent: number;
  highPrice: number;
  lowPrice: number;
  volume: number;
  quoteVolume: number;
}

const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDateLabel(ts: number, tf: Timeframe): string {
  const d = new Date(ts);
  if (tf === "1d" || tf === "1w") {
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  }
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(2)}K`;
  return n.toFixed(2);
}

function formatQty(q: number): string {
  if (q >= 1000) return q.toLocaleString("en-US", { maximumFractionDigits: 1 });
  if (q >= 1) return q.toFixed(3);
  return q.toFixed(4);
}

function computeMA(candles: Candle[], period: number): (number | null)[] {
  return candles.map((_, idx) => {
    if (idx + 1 < period) return null;
    let sum = 0;
    for (let j = idx - period + 1; j <= idx; j++) {
      sum += candles[j].close;
    }
    return sum / period;
  });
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
  const [timeframe, setTimeframe] = useState<Timeframe>("15m");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [ticker24h, setTicker24h] = useState<Ticker24h | null>(null);
  const [asks, setAsks] = useState<DepthLevel[]>([]);
  const [bids, setBids] = useState<DepthLevel[]>([]);
  const [trades, setTrades] = useState<TradeItem[]>([]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pairSearch, setPairSearch] = useState("");

  const symbol = `${coin.coin.toUpperCase()}USDT`;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  // Fetch Binance klines + 24h ticker when coin or timeframe changes
  useEffect(() => {
    let active = true;

    const loadMarket = async () => {
      try {
        const [klinesRes, tickerRes] = await Promise.all([
          fetch(
            `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${timeframe}&limit=80`,
          ),
          fetch(
            `https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}`,
          ),
        ]);

        if (!active) return;

        if (klinesRes.ok) {
          const raw = (await klinesRes.json()) as unknown[][];
          const parsed: Candle[] = raw.map((k) => ({
            time: Number(k[0]),
            open: Number(k[1]),
            high: Number(k[2]),
            low: Number(k[3]),
            close: Number(k[4]),
            volume: Number(k[5]),
          }));
          setCandles(parsed);
        }

        if (tickerRes.ok) {
          const t = (await tickerRes.json()) as Record<string, string>;
          setTicker24h({
            priceChange: Number(t.priceChange),
            priceChangePercent: Number(t.priceChangePercent),
            highPrice: Number(t.highPrice),
            lowPrice: Number(t.lowPrice),
            volume: Number(t.volume),
            quoteVolume: Number(t.quoteVolume),
          });
        }
      } catch {
        // Fallback silently to WebSocket session metrics if REST is blocked
      }
    };

    loadMarket();
    const timer = setInterval(loadMarket, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [symbol, timeframe]);

  // Poll Binance Order Book & Recent Market Trades every 2 seconds
  useEffect(() => {
    let active = true;

    const loadBookAndTrades = async () => {
      try {
        const [depthRes, tradesRes] = await Promise.all([
          fetch(
            `https://api.binance.com/api/v3/depth?symbol=${symbol}&limit=12`,
          ),
          fetch(
            `https://api.binance.com/api/v3/trades?symbol=${symbol}&limit=16`,
          ),
        ]);

        if (!active) return;

        if (depthRes.ok) {
          const d = (await depthRes.json()) as {
            asks: [string, string][];
            bids: [string, string][];
          };
          const parsedAsks: DepthLevel[] = d.asks
            .slice(0, 11)
            .map(([p, q]) => {
              const price = Number(p);
              const qty = Number(q);
              return { price, qty, total: price * qty };
            })
            .reverse();
          const parsedBids: DepthLevel[] = d.bids.slice(0, 11).map(([p, q]) => {
            const price = Number(p);
            const qty = Number(q);
            return { price, qty, total: price * qty };
          });
          setAsks(parsedAsks);
          setBids(parsedBids);
        }

        if (tradesRes.ok) {
          const rawTrades = (await tradesRes.json()) as {
            id: number;
            price: string;
            qty: string;
            time: number;
            isBuyerMaker: boolean;
          }[];
          setTrades(
            rawTrades
              .map((t) => ({
                id: t.id,
                price: Number(t.price),
                qty: Number(t.qty),
                time: t.time,
                isBuyerMaker: t.isBuyerMaker,
              }))
              .reverse(),
          );
        }
      } catch {
        // Ignore transient network errors
      }
    };

    loadBookAndTrades();
    const timer = setInterval(loadBookAndTrades, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [symbol]);

  // Merge live WebSocket price into the latest candle
  const liveCandles = useMemo(() => {
    if (candles.length === 0) return [];
    const copy = [...candles];
    const last = { ...copy[copy.length - 1] };
    last.close = coin.price;
    last.high = Math.max(last.high, coin.price);
    last.low = Math.min(last.low, coin.price);
    copy[copy.length - 1] = last;
    return copy;
  }, [candles, coin.price]);

  const ma7 = useMemo(() => computeMA(liveCandles, 7), [liveCandles]);
  const ma25 = useMemo(() => computeMA(liveCandles, 25), [liveCandles]);
  const ma99 = useMemo(() => computeMA(liveCandles, 99), [liveCandles]);

  const filteredPairs = useMemo(() => {
    const q = pairSearch.trim().toLowerCase();
    return allCoins.filter((c) => (q ? c.coin.toLowerCase().includes(q) : true));
  }, [allCoins, pairSearch]);

  const chgPct = ticker24h ? ticker24h.priceChangePercent : coin.deltaPct;
  const isUp = chgPct >= 0;
  const priceColor =
    coin.tickDirection === "down"
      ? "text-[var(--color-down)]"
      : "text-[var(--color-up)]";

  // Chart SVG dimensions
  const chartW = 820;
  const chartH = 380;
  const padL = 8;
  const padR = 72;
  const padT = 18;
  const volH = 68;
  const priceH = chartH - padT - volH - 28;
  const plotW = chartW - padL - padR;

  const minPrice = liveCandles.length
    ? Math.min(...liveCandles.map((c) => c.low))
    : coin.low;
  const maxPrice = liveCandles.length
    ? Math.max(...liveCandles.map((c) => c.high))
    : coin.high;
  const priceSpan = maxPrice - minPrice || minPrice * 0.002 || 1;

  const maxVol = liveCandles.length
    ? Math.max(...liveCandles.map((c) => c.volume), 1)
    : 1;

  const toX = (i: number) =>
    liveCandles.length <= 1
      ? padL + plotW / 2
      : padL + ((i + 0.5) / liveCandles.length) * plotW;

  const toY = (p: number) =>
    padT + priceH - ((p - minPrice) / priceSpan) * priceH;

  const activeIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < liveCandles.length
      ? hoverIdx
      : liveCandles.length - 1;
  const activeCandle = liveCandles[activeIdx] ?? null;

  const maxBookTotal = Math.max(
    ...asks.map((a) => a.total),
    ...bids.map((b) => b.total),
    1,
  );

  const buildMAPath = (arr: (number | null)[]) => {
    const pts: string[] = [];
    arr.forEach((v, i) => {
      if (v !== null) {
        pts.push(`${pts.length === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`);
      }
    });
    return pts.join(" ");
  };

  return (
    <div className="mt-4 space-y-2">
      {/* Top Binance-style Ticker Header */}
      <section className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="control-btn inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium"
          >
            <svg
              width="13"
              height="13"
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
            <span>{categoryTitle}</span>
          </button>

          <div className="flex items-baseline gap-1.5">
            <h2 className="text-lg font-bold uppercase tracking-tight text-[var(--color-text-primary)]">
              {coin.coin}/USDT
            </h2>
            <span className="rounded bg-[var(--color-bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--color-text-muted)]">
              Spot
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span
              className={`font-mono text-xl font-bold tabular-nums ${priceColor}`}
            >
              {formatPrice(coin.price)}
            </span>
            <span className="font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
              ${formatPrice(coin.price)}
            </span>
          </div>
        </div>

        <dl className="flex flex-wrap items-center gap-5 text-xs">
          <div>
            <dt className="text-[11px] text-[var(--color-text-muted)]">
              24h Chg
            </dt>
            <dd
              className={`font-mono font-medium tabular-nums ${
                isUp ? "text-[var(--color-up)]" : "text-[var(--color-down)]"
              }`}
            >
              {ticker24h
                ? `${ticker24h.priceChange >= 0 ? "+" : ""}${formatPrice(Math.abs(ticker24h.priceChange))} ${chgPct >= 0 ? "+" : ""}${chgPct.toFixed(2)}%`
                : formatDeltaPct(coin.deltaPct)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--color-text-muted)]">
              24h High
            </dt>
            <dd className="font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
              {formatPrice(ticker24h ? ticker24h.highPrice : coin.high)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--color-text-muted)]">
              24h Low
            </dt>
            <dd className="font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
              {formatPrice(ticker24h ? ticker24h.lowPrice : coin.low)}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--color-text-muted)]">
              24h Vol ({coin.coin.toUpperCase()})
            </dt>
            <dd className="font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
              {ticker24h ? formatCompact(ticker24h.volume) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-[var(--color-text-muted)]">
              24h Vol (USDT)
            </dt>
            <dd className="font-mono font-medium tabular-nums text-[var(--color-text-primary)]">
              {ticker24h ? formatCompact(ticker24h.quoteVolume) : "—"}
            </dd>
          </div>
        </dl>
      </section>

      {/* 3-Column Trading Terminal Grid */}
      <div className="grid grid-cols-1 gap-2 xl:grid-cols-[260px_1fr_285px]">
        {/* LEFT: Order Book */}
        <section className="surface-card flex flex-col rounded-xl p-3">
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-2">
            <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
              Order Book
            </h3>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              Live Depth
            </span>
          </div>

          <div className="mt-2 grid grid-cols-3 text-[11px] text-[var(--color-text-muted)]">
            <span>Price(USDT)</span>
            <span className="text-right">Amount</span>
            <span className="text-right">Total</span>
          </div>

          {/* Asks (Sells) */}
          <div className="mt-1.5 space-y-0.5 font-mono text-[11px] tabular-nums">
            {asks.length === 0 ? (
              <p className="py-6 text-center text-[var(--color-text-muted)]">
                Loading book…
              </p>
            ) : (
              asks.map((lvl, idx) => {
                const pct = Math.min(100, (lvl.total / maxBookTotal) * 100);
                return (
                  <div
                    key={`ask-${idx}`}
                    className="relative grid grid-cols-3 items-center px-1 py-0.5"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 right-0 bg-[var(--color-down-soft)]"
                      style={{ width: `${pct}%` }}
                    />
                    <span className="relative text-[var(--color-down)]">
                      {formatPrice(lvl.price)}
                    </span>
                    <span className="relative text-right text-[var(--color-text-secondary)]">
                      {formatQty(lvl.qty)}
                    </span>
                    <span className="relative text-right text-[var(--color-text-muted)]">
                      {formatCompact(lvl.total)}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* Mid Price Spread */}
          <div className="my-2 flex items-center justify-between border-y border-[var(--color-border-subtle)] py-1.5">
            <span
              className={`font-mono text-base font-bold tabular-nums ${priceColor}`}
            >
              {formatPrice(coin.price)}{" "}
              <span aria-hidden="true" className="text-xs">
                {coin.tickDirection === "down" ? "↓" : "↑"}
              </span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
              ${formatPrice(coin.price)}
            </span>
          </div>

          {/* Bids (Buys) */}
          <div className="space-y-0.5 font-mono text-[11px] tabular-nums">
            {bids.map((lvl, idx) => {
              const pct = Math.min(100, (lvl.total / maxBookTotal) * 100);
              return (
                <div
                  key={`bid-${idx}`}
                  className="relative grid grid-cols-3 items-center px-1 py-0.5"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 bg-[var(--color-up-soft)]"
                    style={{ width: `${pct}%` }}
                  />
                  <span className="relative text-[var(--color-up)]">
                    {formatPrice(lvl.price)}
                  </span>
                  <span className="relative text-right text-[var(--color-text-secondary)]">
                    {formatQty(lvl.qty)}
                  </span>
                  <span className="relative text-right text-[var(--color-text-muted)]">
                    {formatCompact(lvl.total)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* CENTER: Big Candlestick + Volume + MA Chart */}
        <section className="surface-card flex flex-col rounded-xl p-3 sm:p-4">
          {/* Timeframe Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-2.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-xs text-[var(--color-text-muted)]">
                Time
              </span>
              {TIMEFRAMES.map((tf) => {
                const active = tf === timeframe;
                return (
                  <button
                    key={tf}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setHoverIdx(null);
                      setTimeframe(tf);
                    }}
                    className={`rounded px-2 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className="text-[#f0b90b]">
                MA(7){" "}
                {ma7[activeIdx] !== null && ma7[activeIdx] !== undefined
                  ? formatPrice(ma7[activeIdx]!)
                  : "—"}
              </span>
              <span className="text-[#e84393]">
                MA(25){" "}
                {ma25[activeIdx] !== null && ma25[activeIdx] !== undefined
                  ? formatPrice(ma25[activeIdx]!)
                  : "—"}
              </span>
              <span className="text-[#a855f7]">
                MA(99){" "}
                {ma99[activeIdx] !== null && ma99[activeIdx] !== undefined
                  ? formatPrice(ma99[activeIdx]!)
                  : "—"}
              </span>
            </div>
          </div>

          {/* OHLC Readout Strip */}
          {activeCandle && (
            <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
              <span>{formatDateLabel(activeCandle.time, timeframe)}</span>
              <span>
                O{" "}
                <span className="text-[var(--color-text-primary)]">
                  {formatPrice(activeCandle.open)}
                </span>
              </span>
              <span>
                H{" "}
                <span className="text-[var(--color-up)]">
                  {formatPrice(activeCandle.high)}
                </span>
              </span>
              <span>
                L{" "}
                <span className="text-[var(--color-down)]">
                  {formatPrice(activeCandle.low)}
                </span>
              </span>
              <span>
                C{" "}
                <span className="text-[var(--color-text-primary)]">
                  {formatPrice(activeCandle.close)}
                </span>
              </span>
              <span>
                Vol{" "}
                <span className="text-[var(--color-accent)]">
                  {formatCompact(activeCandle.volume)}
                </span>
              </span>
            </div>
          )}

          {/* Candlestick & Volume SVG */}
          <div className="mt-2 flex-1">
            {liveCandles.length === 0 ? (
              <div className="flex h-[380px] items-center justify-center text-xs text-[var(--color-text-muted)]">
                Loading {symbol} candlesticks…
              </div>
            ) : (
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-[360px] w-full select-none sm:h-[420px]"
                role="img"
                aria-label={`${symbol} candlestick chart`}
                onMouseLeave={() => setHoverIdx(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = ((e.clientX - rect.left) / rect.width) * chartW;
                  const idx = Math.floor(
                    ((relX - padL) / plotW) * liveCandles.length,
                  );
                  if (idx >= 0 && idx < liveCandles.length) {
                    setHoverIdx(idx);
                  }
                }}
              >
                {/* Price Grid + Right Axis Labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + t * priceH;
                  const labelPrice = maxPrice - t * priceSpan;
                  return (
                    <g key={t}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={padL + plotW}
                        y2={y}
                        stroke="oklch(1 0 0 / 0.06)"
                        strokeWidth="1"
                      />
                      <text
                        x={padL + plotW + 6}
                        y={y + 4}
                        fill="oklch(0.57 0.012 255)"
                        fontSize="10"
                        fontFamily="var(--font-mono), monospace"
                      >
                        {formatPrice(labelPrice)}
                      </text>
                    </g>
                  );
                })}

                {/* Candles + Volume Bars */}
                {liveCandles.map((c, idx) => {
                  const x = toX(idx);
                  const stepW = plotW / liveCandles.length;
                  const candleW = Math.max(2, stepW * 0.62);
                  const up = c.close >= c.open;
                  const color = up ? "var(--color-up)" : "var(--color-down)";

                  const yHigh = toY(c.high);
                  const yLow = toY(c.low);
                  const yOpen = toY(c.open);
                  const yClose = toY(c.close);
                  const bodyTop = Math.min(yOpen, yClose);
                  const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

                  const volTop = padT + priceH + 14;
                  const barH = Math.max(1, (c.volume / maxVol) * volH);
                  const barY = volTop + volH - barH;

                  return (
                    <g key={c.time}>
                      <line
                        x1={x}
                        y1={yHigh}
                        x2={x}
                        y2={yLow}
                        stroke={color}
                        strokeWidth="1.2"
                      />
                      <rect
                        x={x - candleW / 2}
                        y={bodyTop}
                        width={candleW}
                        height={bodyH}
                        fill={color}
                        rx="0.5"
                      />
                      <rect
                        x={x - candleW / 2}
                        y={barY}
                        width={candleW}
                        height={barH}
                        fill={color}
                        opacity="0.45"
                      />
                    </g>
                  );
                })}

                {/* Moving Averages */}
                <path
                  d={buildMAPath(ma99)}
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth="1.2"
                  opacity="0.85"
                />
                <path
                  d={buildMAPath(ma25)}
                  fill="none"
                  stroke="#e84393"
                  strokeWidth="1.2"
                  opacity="0.85"
                />
                <path
                  d={buildMAPath(ma7)}
                  fill="none"
                  stroke="#f0b90b"
                  strokeWidth="1.2"
                  opacity="0.9"
                />

                {/* Current Price Horizontal Line + Axis Pill */}
                <line
                  x1={padL}
                  y1={toY(coin.price)}
                  x2={padL + plotW}
                  y2={toY(coin.price)}
                  stroke={isUp ? "var(--color-up)" : "var(--color-down)"}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />
                <rect
                  x={padL + plotW + 2}
                  y={toY(coin.price) - 9}
                  width={padR - 4}
                  height={18}
                  rx="3"
                  fill={isUp ? "var(--color-up)" : "var(--color-down)"}
                />
                <text
                  x={padL + plotW + 6}
                  y={toY(coin.price) + 3.5}
                  fill="#0b0e11"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-mono), monospace"
                >
                  {formatPrice(coin.price)}
                </text>

                {/* Crosshair */}
                {hoverIdx !== null && activeCandle && (
                  <g>
                    <line
                      x1={toX(hoverIdx)}
                      y1={padT}
                      x2={toX(hoverIdx)}
                      y2={padT + priceH + volH + 14}
                      stroke="oklch(1 0 0 / 0.25)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={padL}
                      y1={toY(activeCandle.close)}
                      x2={padL + plotW}
                      y2={toY(activeCandle.close)}
                      stroke="oklch(1 0 0 / 0.25)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                  </g>
                )}

                {/* Bottom Time Axis Labels */}
                {[0, 0.25, 0.5, 0.75, 0.99].map((t) => {
                  const idx = Math.min(
                    liveCandles.length - 1,
                    Math.floor(t * liveCandles.length),
                  );
                  const c = liveCandles[idx];
                  if (!c) return null;
                  return (
                    <text
                      key={t}
                      x={toX(idx)}
                      y={chartH - 4}
                      textAnchor="middle"
                      fill="oklch(0.57 0.012 255)"
                      fontSize="10"
                      fontFamily="var(--font-mono), monospace"
                    >
                      {formatDateLabel(c.time, timeframe)}
                    </text>
                  );
                })}
              </svg>
            )}
          </div>
        </section>

        {/* RIGHT: Pairs Watchlist + Live Market Trades */}
        <div className="flex flex-col gap-2">
          {/* Pairs Watchlist */}
          <section className="surface-card flex flex-col rounded-xl p-3">
            <div className="relative">
              <label htmlFor="terminal-pair-search" className="sr-only">
                Search pairs
              </label>
              <input
                id="terminal-pair-search"
                type="search"
                value={pairSearch}
                onChange={(e) => setPairSearch(e.target.value)}
                placeholder="Search pair…"
                className="min-h-[34px] w-full rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] sm:text-xs"
              />
            </div>

            <div className="mt-2 grid grid-cols-3 text-[11px] text-[var(--color-text-muted)]">
              <span>Pair</span>
              <span className="text-right">Last Price</span>
              <span className="text-right">Session</span>
            </div>

            <div className="mt-1 max-h-[210px] space-y-0.5 overflow-y-auto pr-0.5 font-mono text-xs tabular-nums">
              {filteredPairs.map((item) => {
                const selected = item.coin === coin.coin;
                const up = item.deltaPct >= 0;
                return (
                  <button
                    key={item.coin}
                    type="button"
                    onClick={() => {
                      setHoverIdx(null);
                      onSelectCoin(item.coin);
                    }}
                    className={`grid w-full grid-cols-3 items-center rounded px-1.5 py-1 text-left transition-colors ${
                      selected
                        ? "bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]"
                        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface-hover)]"
                    }`}
                  >
                    <span className="font-sans text-xs font-semibold uppercase">
                      {item.coin}
                      <span className="text-[10px] font-normal text-[var(--color-text-muted)]">
                        /USDT
                      </span>
                    </span>
                    <span className="text-right text-[11px]">
                      {formatPrice(item.price)}
                    </span>
                    <span
                      className={`text-right text-[11px] ${
                        up
                          ? "text-[var(--color-up)]"
                          : "text-[var(--color-down)]"
                      }`}
                    >
                      {formatDeltaPct(item.deltaPct)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Market Trades */}
          <section className="surface-card flex flex-1 flex-col rounded-xl p-3">
            <h3 className="border-b border-[var(--color-border-subtle)] pb-2 text-xs font-semibold text-[var(--color-text-primary)]">
              Market Trades
            </h3>

            <div className="mt-2 grid grid-cols-3 text-[11px] text-[var(--color-text-muted)]">
              <span>Price(USDT)</span>
              <span className="text-right">Amount</span>
              <span className="text-right">Time</span>
            </div>

            <div className="mt-1 max-h-[220px] space-y-0.5 overflow-y-auto font-mono text-[11px] tabular-nums">
              {trades.length === 0 ? (
                <p className="py-6 text-center text-[var(--color-text-muted)]">
                  Loading trades…
                </p>
              ) : (
                trades.map((t) => (
                  <div
                    key={t.id}
                    className="grid grid-cols-3 items-center px-1 py-0.5"
                  >
                    <span
                      className={
                        t.isBuyerMaker
                          ? "text-[var(--color-down)]"
                          : "text-[var(--color-up)]"
                      }
                    >
                      {formatPrice(t.price)}
                    </span>
                    <span className="text-right text-[var(--color-text-secondary)]">
                      {formatQty(t.qty)}
                    </span>
                    <span className="text-right text-[var(--color-text-muted)]">
                      {formatTime(t.time)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Bottom Live Ticker Strip */}
      <section
        aria-label="Live market ticker"
        className="surface-card flex items-center gap-4 overflow-x-auto rounded-xl px-4 py-2 font-mono text-xs tabular-nums"
      >
        <span className="inline-flex shrink-0 items-center gap-1.5 font-sans text-[11px] font-medium text-[var(--color-up)]">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-[var(--color-up)]"
          />
          Stable connection
        </span>
        <div className="flex items-center gap-5">
          {allCoins.map((c) => (
            <button
              key={c.coin}
              type="button"
              onClick={() => {
                setHoverIdx(null);
                onSelectCoin(c.coin);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 text-[11px] hover:underline"
            >
              <span className="font-sans font-semibold uppercase text-[var(--color-text-secondary)]">
                {c.coin}/USDT
              </span>
              <span
                className={
                  c.deltaPct >= 0
                    ? "text-[var(--color-up)]"
                    : "text-[var(--color-down)]"
                }
              >
                {formatDeltaPct(c.deltaPct)}
              </span>
              <span className="text-[var(--color-text-primary)]">
                {formatPrice(c.price)}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
