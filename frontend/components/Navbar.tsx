"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Core" },
  { href: "/market", label: "L1 Market" },
  { href: "/eth", label: "ETH DeFi" },
  { href: "/sol", label: "SOL Ecosystem" },
  { href: "/trending", label: "AI & Trending" },
] as const;

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 self-start text-sm font-semibold tracking-tight text-[var(--color-text-primary)]"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)]"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 16 16"
              fill="none"
              className="text-[var(--color-accent)]"
            >
              <path
                d="M2 11.5L6 7.5L9 10L14 4.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M11 4.5H14V7.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>CryptoTape</span>
        </Link>

        <nav
          aria-label="Market categories"
          className="flex items-center gap-1 overflow-x-auto rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className="nav-pill inline-flex min-h-[36px] items-center whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-medium text-[var(--color-text-secondary)]"
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
