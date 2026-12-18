import { Navbar } from "@/components/features/navbar";
import { SiteTabNav } from "@/components/layout/site-tab-nav";

export default function CollectionsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Navbar />
      <SiteTabNav />
      <main className="max-w-6xl md:w-full md:mx-auto px-4 py-8">
        {children}
      </main>
    </>
  );
}
