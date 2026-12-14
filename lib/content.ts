export const TESTIMONIALS = [
  {
    name: "Priya Sharma",
    role: "Home Bakery Owner · Pune",
    quote: "Earlier, WhatsApp messages about cake flavours, prices and designs got confusing! Now I simply share my BEEVO link. Customers can browse everything while I'm busy baking. It's made things much easier.",
    image: "/images/testimonials/priya-sharma.png",
    previewOnly: true as const,
  },
  {
    name: "Ananya Patel",
    role: "Boutique Owner · Ahmedabad",
    quote: "I have so many sizes, colours and designs to manage. BEEVO helps me keep my collection organised in one place. No more explaining every little detail separately.",
    image: "/images/testimonials/ananya-patel.png",
    previewOnly: true as const,
  },
  {
    name: "Rahul Verma",
    role: "Jewellery Seller · Jaipur",
    quote: "Instagram brings customers, but BEEVO makes sharing my catalogue easier. I just send one link instead of forwarding product photos all day. Simple and useful.",
    image: "/images/testimonials/rahul-verma.png",
    previewOnly: true as const,
  },
  {
    name: "Sneha Iyer",
    role: "Digital Product Creator · Bengaluru",
    quote: "Pehle customers ko products explain karne mein kaafi time lagta tha. Ab main bas apna BEEVO link share karti hoon. Everything is organised in one place!",
    image: "/images/testimonials/sneha-iyer.png",
    previewOnly: true as const,
  },
];

/** Legacy preview fixture retained for content-approval regression coverage. */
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
