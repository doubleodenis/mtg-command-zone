import { PageHeader } from "@/components/layout";
import { SiteTabNav } from "@/components/layout/site-tab-nav";
import { CollectionForm } from "@/components/collection";

export default function NewCollectionPage() {
  return (
    <>
      <SiteTabNav />
      <main className="mx-auto w-full max-w-2xl px-4 py-8 space-y-6">
        <PageHeader
          title="Make a pod"
          
        />
        <CollectionForm />
      </main>
    </>
  );
}
