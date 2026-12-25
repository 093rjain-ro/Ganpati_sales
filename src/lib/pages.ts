export const STORE_PAGE_DEFINITIONS = [
  { slug: "contact", label: "Contact Us", href: "/contact" },
  { slug: "privacy", label: "Privacy Policy", href: "/privacy" },
  { slug: "terms", label: "Terms & Conditions", href: "/terms" },
  { slug: "shipping", label: "Shipping & Delivery", href: "/shipping" },
  { slug: "returns", label: "Returns & Refunds", href: "/returns" },
] as const;

export type StorePageSlug = (typeof STORE_PAGE_DEFINITIONS)[number]["slug"];

const VALID_SLUGS = new Set<string>(STORE_PAGE_DEFINITIONS.map((p) => p.slug));

export function isValidStorePageSlug(slug: string): slug is StorePageSlug {
  return VALID_SLUGS.has(slug);
}
