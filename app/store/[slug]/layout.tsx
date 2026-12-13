import { StorefrontCartProvider } from "@/components/StorefrontCart";

type Props = { params: Promise<{ slug: string }>; children: React.ReactNode };

export default async function StoreLayout({ params, children }: Props) {
  const { slug } = await params;
  return <StorefrontCartProvider slug={slug}>{children}</StorefrontCartProvider>;
}
