export type BlogPost = {
  slug: string; title: string; excerpt: string; category: string;
  image: string; imageAlt: string; previewOnly: true; body: string[];
};

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "whatsapp-order-handoff-explained",
    title: "How WhatsApp order handoff actually works (and what it doesn't claim)",
    excerpt: "Opening WhatsApp with a pre-filled order is not the same as a delivered message. Here's the honest flow BEEVO uses.",
    category: "Product guide", image: "/images/blog-whatsapp.jpg",
    imageAlt: "Seller checking orders on a smartphone in a warm cafe",
    previewOnly: true,
    body: [
      "When a customer taps 'Order on WhatsApp' on a BEEVO storefront, BEEVO builds a readable order summary — product, variant, quantity, name and address — and opens WhatsApp with that text pre-filled in the chat with the seller's number.",
      "The customer still presses send. BEEVO does not claim that opening WhatsApp means a message was delivered or read. The seller confirms the order in the conversation, exactly as they would today.",
      "What BEEVO adds is structure: the same order summary is saved to the seller's order list, so nothing depends on scrolling through chat history to find what was ordered.",
    ],
  },
  {
    slug: "instagram-sellers-store-link",
    title: "From Instagram bio link to a proper store link: a seller's checklist",
    excerpt: "Your bio link is prime real estate. Here's how to make it point to a store that can take an order, not just a list of links.",
    category: "Seller guide", image: "/images/blog-instagram.jpg",
    imageAlt: "Instagram seller photographing products with a phone on a tripod",
    previewOnly: true,
    body: [
      "Instagram sellers often start with a link-in-bio page that shows photos and a WhatsApp number. That works until a customer has to ask 'is this available in size M?' for every product.",
      "A store link changes the job: each product has its own page with photos, price, options and variants, and the order summary is built automatically. The bio link points to the store; each post can point to a product.",
      "Checklist: one clear store URL, product photos in consistent light, variants for size/colour, and a WhatsApp number the seller actually checks.",
    ],
  },
];

export const TESTIMONIALS_PREVIEW = [
  { name: "Sample Seller A", role: "Preview placeholder — not a real customer", quote: "Sample quote for layout evaluation: a seller describes setting up a store and receiving an order on WhatsApp.", previewOnly: true as const },
  { name: "Sample Seller B", role: "Preview placeholder — not a real customer", quote: "Sample quote for layout evaluation: a seller describes organising products and variants in one catalogue.", previewOnly: true as const },
];

export const FAQS = [
  { q: "Is there a free plan or free trial?", a: "No. BEEVO has no free plan and no free trial. Every store is on a paid subscription: ₹299 for 1 month, ₹799 for 3 months, or ₹2,499 for 12 months. All paid terms include the same product features." },
  { q: "How does a customer pay me for an order?", a: "In V1, BEEVO does not take payments for seller orders. The customer confirms the order with you on WhatsApp, and you arrange payment and delivery as you do today (UPI, cash on delivery, bank transfer, etc.). Razorpay in BEEVO is only for your BEEVO subscription." },
  { q: "Does BEEVO send the WhatsApp message automatically?", a: "No. BEEVO opens WhatsApp with the order summary pre-filled. The customer reviews it and presses send. Opening WhatsApp does not mean a message has been delivered or read." },
  { q: "Can I choose a different storefront theme?", a: "No. BEEVO has exactly one default storefront theme. Every seller uses the same rendering system, so your store always looks clean and consistent." },
  { q: "What happens when my subscription ends?", a: "Renewal is manual in V1. If your subscription lapses, your storefront stops accepting new orders until you renew. Your products and order history are kept so you can resume." },
  { q: "Can I sell digital products?", a: "Yes. You can list digital products, attach files, and share delivery details through WhatsApp after the order is confirmed. BEEVO does not process the customer's payment for you." },
];
