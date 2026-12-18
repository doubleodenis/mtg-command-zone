import { PageHeader } from "@/components/layout";
import { SiteTabNav } from "@/components/layout/site-tab-nav";
import { CollectionForm } from "@/components/collection";

export default function NewCollectionPage() {
  return (
    <>
      <SiteTabNav />
      <main className="max-w-2xl md:mx-auto px-4 py-8 space-y-6">
        <PageHeader
          title="Make a pod"
          
        />
        <CollectionForm />
      </main>
    </>
  );
}
