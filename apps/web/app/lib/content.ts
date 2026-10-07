import { site } from "./site";

/**
 * Policy, FAQ and About copy. Drafts written for a Nigerian gadget store:
 * have them reviewed (especially privacy and terms) before launch, and keep
 * the "updated" dates current when you change them.
 */

export interface ContentSection {
  heading: string;
  paragraphs?: string[];
  list?: string[];
}

export interface PolicyPage {
  slug: string;
  title: string;
  description: string;
  updated: string;
  intro: string;
  sections: ContentSection[];
}

const contactLine = `WhatsApp ${site.phone}, email ${site.email}`;

export const policies: PolicyPage[] = [
  {
    slug: "shipping",
    title: "Shipping & delivery",
    description: "Delivery areas, fees, times and in-store pickup at Dreytheplug.",
    updated: "2026-10-07",
    intro:
      "We deliver across Nigeria. You'll see the exact fee and delivery time for your area at checkout, before you pay.",
    sections: [
      {
        heading: "Delivery areas and fees",
        paragraphs: [
          "Choose your delivery area at checkout to see its fee and estimated delivery time. Some orders qualify for free delivery; when they do, checkout shows it.",
        ],
      },
      {
        heading: "When your order ships",
        list: [
          "We pack your order once payment is confirmed. Bank transfers are confirmed by our team, usually within working hours; card payments are confirmed automatically.",
          "We email you when it ships, with the courier and tracking details if they're available.",
          "You can follow your order at any time on the Track your order page, using your order reference and email.",
        ],
      },
      {
        heading: "Receiving your order",
        list: [
          "Please check the parcel is sealed and undamaged before you accept it. If it isn't, refuse it and message us straight away.",
          "Keep the box and all accessories until you're happy with the device, in case it needs to come back under our returns or warranty policy.",
        ],
      },
      {
        heading: "In-store pickup",
        paragraphs: [
          `Pickup is free. We'll email you when your order is ready; bring your order reference and a photo ID. Our shop: ${site.address}.`,
        ],
      },
    ],
  },
  {
    slug: "returns",
    title: "Returns & refunds",
    description: "How to return a device to Dreytheplug and how refunds work.",
    updated: "2026-10-07",
    intro:
      "We want you to be happy with every purchase. If something isn't right, here's how returns and refunds work.",
    sections: [
      {
        heading: "Change of mind (7 days)",
        list: [
          "You can return a device within 7 days of delivery if it's unused, in its original sealed packaging, with all accessories.",
          "Opened or activated devices can't be returned for a change of mind, but they're still covered by our warranty for faults.",
          "Earphones and other in-ear audio can only be returned unopened, for hygiene reasons.",
        ],
      },
      {
        heading: "Faulty or wrong items",
        paragraphs: [
          "If your device is faulty when it arrives, or it isn't what you ordered, tell us within 48 hours of delivery. We'll repair, replace or refund it at no cost to you, including any delivery fee.",
        ],
      },
      {
        heading: "How to start a return",
        list: [
          `Contact us (${contactLine}) with your order reference and a short description or photo of the problem.`,
          "We'll arrange a pickup or tell you where to drop the item off.",
          "We inspect returned items within 2 working days of receiving them.",
        ],
      },
      {
        heading: "Refunds",
        list: [
          "Bank transfer orders are refunded to the account you paid from, usually within 3 working days of approval.",
          "Card, bank and USSD payments made through Paystack are refunded to the same method. Banks usually take 5–10 working days to show it.",
          "We email you when your refund has been sent.",
        ],
      },
    ],
  },
  {
    slug: "warranty",
    title: "Warranty",
    description: "What Dreytheplug's warranty covers and how to make a claim.",
    updated: "2026-10-07",
    intro:
      "Every device we sell comes with a store warranty. The length is shown on each product page and on your receipt, and it starts on the day you receive the device.",
    sections: [
      {
        heading: "What's covered",
        list: [
          "Faults in materials or workmanship under normal use, for New, UK-used, US-used and Refurbished devices alike.",
          "Repair, or replacement with the same or an equivalent model if repair isn't possible.",
        ],
      },
      {
        heading: "What isn't covered",
        list: [
          "Physical damage such as cracked screens, dents or bends.",
          "Liquid damage.",
          "Repairs or modifications by anyone other than us or the manufacturer.",
          "Normal wear, such as battery capacity gradually reducing over time.",
          "Software problems caused by unofficial software or rooting.",
        ],
      },
      {
        heading: "Making a claim",
        list: [
          `Contact us (${contactLine}) with your order reference or receipt number.`,
          "Back up your data first: repairs can sometimes reset a device.",
          "Most repairs are completed within 7 working days; we'll keep you updated.",
        ],
      },
      {
        heading: "Manufacturer warranty",
        paragraphs: [
          "New devices may also carry the manufacturer's own warranty. Where they do, we'll help you use it.",
        ],
      },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    description: "How Dreytheplug collects, uses and protects your personal data.",
    updated: "2026-10-07",
    intro: `${site.name} ("we") respects your privacy and processes personal data in line with the Nigeria Data Protection Act 2023. This policy explains what we collect, why, and your rights.`,
    sections: [
      {
        heading: "What we collect",
        list: [
          "Details you give us: your name, email, phone number and delivery address, and your account password (stored only as a secure hash).",
          "Order details: what you bought, how you paid and your order history.",
          "Proof of payment you upload for bank transfers, stored privately and only seen by our staff.",
          "Technical data such as your IP address, used to keep the site secure and prevent abuse.",
          "If you accept analytics cookies: how you use our site (pages viewed, products added to cart).",
        ],
      },
      {
        heading: "What we don't collect",
        paragraphs: [
          "Card details. Card, bank and USSD payments are handled entirely by Paystack on its own secure pages; we never see or store your card number.",
        ],
      },
      {
        heading: "How we use it",
        list: [
          "To process and deliver your orders, send receipts and order updates, and provide warranty support.",
          "To run your account, saved addresses and wishlist.",
          "To keep the site secure and prevent fraud.",
          "To understand and improve the site, only if you allow analytics cookies.",
        ],
      },
      {
        heading: "Who we share it with",
        paragraphs: [
          "Only service providers that help us run the store, under agreements that protect your data: Paystack (payments), Brevo (emails), Cloudinary (images and payment proofs), MongoDB Atlas, Vercel and Render (hosting), our delivery partners (name, phone and address only), and, if you accept analytics, Google Analytics and Meta. Some of these providers store data outside Nigeria, with safeguards required by law. We never sell your data.",
        ],
      },
      {
        heading: "How long we keep it",
        paragraphs: [
          "We keep order records for as long as tax and accounting law requires (generally 6 years). Account data is kept while your account is open. Payment proofs are kept with the order record.",
        ],
      },
      {
        heading: "Your rights",
        paragraphs: [
          `You can ask to see, correct or delete your personal data, object to its use, or withdraw consent for analytics at any time (use "Cookie settings" at the bottom of any page). Contact us at ${site.email}. You can also complain to the Nigeria Data Protection Commission.`,
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "We use essential cookies to keep you signed in and remember your cart. Analytics and advertising cookies are only set if you accept them.",
        ],
      },
    ],
  },
  {
    slug: "terms",
    title: "Terms of service",
    description: "The terms that apply when you shop with Dreytheplug.",
    updated: "2026-10-07",
    intro: `These terms apply when you use this website or buy from ${site.name}. By placing an order you agree to them.`,
    sections: [
      {
        heading: "Products and prices",
        list: [
          "Prices are in Nigerian naira and include any applicable taxes. Delivery fees are shown separately at checkout.",
          "We describe each device's condition (New, UK-used, US-used, Refurbished) as accurately as we can. Used and refurbished devices may show light signs of use.",
          "If we make a pricing error, we'll contact you before your order is processed and you can cancel for a full refund.",
        ],
      },
      {
        heading: "Orders and payment",
        list: [
          "Your order is reserved once placed. Bank transfers must be paid within the time shown on your order page; card payments within the time shown at checkout. Unpaid orders are then cancelled and the items released.",
          "Only pay into the bank account shown on your order page or in your order email. We will never ask you to pay into a different account by phone or message.",
          "An order is confirmed when we confirm your payment and email your receipt.",
        ],
      },
      {
        heading: "Cancellations",
        paragraphs: [
          "You can cancel an unpaid order at any time by contacting us, or simply not paying. Paid orders that haven't shipped can be cancelled for a full refund; after delivery our returns policy applies.",
        ],
      },
      {
        heading: "Accounts",
        paragraphs: [
          "Keep your password private. You're responsible for orders placed from your account. We may suspend accounts used for fraud or abuse.",
        ],
      },
      {
        heading: "Liability",
        paragraphs: [
          "Nothing in these terms limits your rights under the Federal Competition and Consumer Protection Act. Otherwise, our liability for any order is limited to the amount you paid for it.",
        ],
      },
      {
        heading: "Governing law",
        paragraphs: ["These terms are governed by the laws of the Federal Republic of Nigeria."],
      },
    ],
  },
];

export const policyBySlug = (slug: string) => policies.find((p) => p.slug === slug);

export interface Faq {
  q: string;
  a: string;
}

export const faqs: { topic: string; items: Faq[] }[] = [
  {
    topic: "Products",
    items: [
      {
        q: "Are your devices original?",
        a: "Yes. We only sell genuine devices, and every one is checked before it's sent out. Each comes with our store warranty.",
      },
      {
        q: "What do UK-used and US-used mean?",
        a: "They're pre-owned devices imported from the UK or US, tested and graded by us. They work fully and may show light signs of use. Refurbished devices have had parts replaced or repaired to work like new.",
      },
      {
        q: "How long is the warranty?",
        a: "It depends on the device and is shown on every product page and on your receipt. See our warranty policy for what's covered.",
      },
    ],
  },
  {
    topic: "Paying",
    items: [
      {
        q: "How can I pay?",
        a: "By bank transfer to our business account (shown after you place your order), or, where available, by card, bank or USSD through Paystack.",
      },
      {
        q: "Is paying by bank transfer safe?",
        a: "Yes, as long as you only pay into the account shown on your order page or in your order email, using your order reference. We will never ask you to pay into a different account by phone or message.",
      },
      {
        q: "How long do I have to pay by transfer?",
        a: "Your order page shows the deadline. Upload your transfer receipt (or send it to us on WhatsApp) so we can confirm it quickly. Unpaid orders are cancelled after the deadline.",
      },
    ],
  },
  {
    topic: "Delivery",
    items: [
      {
        q: "How long does delivery take?",
        a: "It depends on your area; checkout shows the estimate for each delivery area. We ship once your payment is confirmed.",
      },
      {
        q: "Can I pick up my order?",
        a: `Yes, pickup is free. We'll email you when it's ready. Our shop: ${site.address}.`,
      },
      {
        q: "How do I track my order?",
        a: "Use the Track your order page with your order reference and email, or sign in to see all your orders.",
      },
    ],
  },
  {
    topic: "Returns",
    items: [
      {
        q: "Can I return a device?",
        a: "Unused devices in sealed packaging can be returned within 7 days. Faulty devices are repaired, replaced or refunded under our warranty. See our returns policy for details.",
      },
    ],
  },
];
