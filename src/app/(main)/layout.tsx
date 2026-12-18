import { Navbar } from "@/components/features/navbar";
import { SiteTabNav } from "@/components/layout/site-tab-nav";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Navbar />
      <SiteTabNav />
      <main className="max-w-6xl px-4 py-8 md:mx-auto">
        {children}
      </main>
    </>
  );
}
