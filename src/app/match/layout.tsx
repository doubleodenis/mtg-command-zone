import { Navbar } from "@/components/features/navbar";
import { SiteTabNav } from "@/components/layout/site-tab-nav";

export default function MatchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Navbar />
      <SiteTabNav />
      {children}
    </>
  );
}
