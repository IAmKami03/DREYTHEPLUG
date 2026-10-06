/** Main shop categories. Phase 2 replaces this with categories from the API. */
export const mainCategories = [
  { label: "Phones", href: "/category/phones" },
  { label: "Laptops", href: "/category/laptops" },
  { label: "Tablets", href: "/category/tablets" },
  { label: "Accessories", href: "/category/accessories" },
  { label: "Audio & Wearables", href: "/category/audio-wearables" },
  { label: "Gaming", href: "/category/gaming" },
] as const;

export const helpLinks = [
  { label: "Track your order", href: "/track-order" },
  { label: "FAQ", href: "/faq" },
  { label: "Contact us", href: "/contact" },
  { label: "Shipping & delivery", href: "/policies/shipping" },
  { label: "Returns", href: "/policies/returns" },
  { label: "Warranty", href: "/policies/warranty" },
] as const;

export const companyLinks = [
  { label: "About us", href: "/about" },
  { label: "Privacy policy", href: "/policies/privacy" },
  { label: "Terms of service", href: "/policies/terms" },
] as const;
