import Link from "next/link";
import { MARKET_CATEGORIES } from "@/lib/markets";

export default function Footer() {
  return (
    <footer className="border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)]">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
              CryptoTape
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-muted)]">
              Real-time cryptocurrency spot prices streamed from Binance
              WebSockets with 20-minute rolling market history.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Market Categories
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              {MARKET_CATEGORIES.map((cat) => (
                <li key={cat.href}>
                  <Link
                    href={cat.href}
                    className="text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-primary)]"
                  >
                    {cat.title} ({cat.coins.slice(0, 3).join(", ")})
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Resources
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs">
              <li>
                <a
                  href="https://github.com/ShivamIT23/Real-Time-Crypto-Tracker"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-primary)]"
                >
                  GitHub Repository
                </a>
              </li>
              <li>
                <Link
                  href="/sitemap.xml"
                  className="text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-primary)]"
                >
                  XML Sitemap
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
