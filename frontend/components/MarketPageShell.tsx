import Link from "next/link";
import CryptoDashboard from "@/components/CryptoDashboard";
import {
  fetchInitialHistory,
  MARKET_CATEGORIES,
  SITE_URL,
  type MarketCategory,
} from "@/lib/markets";

export default async function MarketPageShell({
  category,
}: {
  category: MarketCategory;
}) {
  const initialData = await fetchInitialHistory(category.slug);
  const pageUrl = `${SITE_URL}${category.href === "/" ? "" : category.href}`;
  const otherCategories = MARKET_CATEGORIES.filter(
    (c) => c.slug !== category.slug,
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: category.seoTitle,
        description: category.description,
        isPartOf: {
          "@id": `${SITE_URL}#website`,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Core Assets",
            item: SITE_URL,
          },
          ...(category.href !== "/"
            ? [
                {
                  "@type": "ListItem",
                  position: 2,
                  name: category.title,
                  item: pageUrl,
                },
              ]
            : []),
        ],
      },
      {
        "@type": "ItemList",
        name: `${category.title} Live Pairs`,
        itemListElement: category.coins.map((symbol, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: `${symbol}/USDT`,
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <CryptoDashboard
        endpoint={category.endpoint}
        title={category.title}
        initialData={initialData}
      />

      <section
        aria-label="Explore other cryptocurrency markets"
        className="mx-auto mt-10 max-w-6xl px-4 sm:px-6"
      >
        <div className="border-t border-[var(--color-border-subtle)] pt-8">
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Explore Other Live Markets
          </h2>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            {category.description}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {otherCategories.map((cat) => (
              <Link
                key={cat.href}
                href={cat.href}
                className="surface-card flex flex-col justify-between rounded-xl p-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {cat.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-muted)]">
                    {cat.coins.slice(0, 5).join(", ")}
                    {cat.coins.length > 5 ? ` +${cat.coins.length - 5}` : ""}
                  </p>
                </div>
                <span className="mt-3 text-xs font-medium text-[var(--color-accent)]">
                  View live feed →
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
