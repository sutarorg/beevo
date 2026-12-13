export const SITE = {
  name: "BEEVO",
  domain: "https://beevo.in",
  tagline: "WhatsApp-first online-store builder for Indian sellers",
  email: "tejassutar.business@gmail.com",
  supportEmail: "tejassutar.business@gmail.com",
} as const;

export const NAV = [
  { label: "Features", href: "/features/" },
  { label: "How it works", href: "/how-it-works/" },
  { label: "Use cases", href: "/for-instagram-sellers/" },
  { label: "Pricing", href: "/pricing/" },
  { label: "Resources", href: "/blog/" },
] as const;

/** Fixed business rules — integer paise is authoritative. */
export type Plan = { id: string; name: string; months: number; pricePaise: number; priceLabel: string; per: string; blurb: string; badge?: string };
export const PLANS: Plan[] = [
  { id: "monthly", name: "1 Month", months: 1, pricePaise: 29900, priceLabel: "₹299", per: "/ month", blurb: "For testing your store with real orders." },
  { id: "quarterly", name: "3 Months", months: 3, pricePaise: 79900, priceLabel: "₹799", per: "/ 3 months", blurb: "For sellers growing steadily.", badge: "Most popular" },
  { id: "annual", name: "12 Months", months: 12, pricePaise: 249900, priceLabel: "₹2,499", per: "/ 12 months", blurb: "Best value for an established store." },
];

export const FEATURES_ALL_PAID = "Same product features on every paid term. No free plan, no free trial. Manual renewal in V1.";
