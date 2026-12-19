import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui";
import { PageHeader} from "@/components/layout";
import { PodStandingRow } from "@/components/features/collection-activity-card";
import { createClient } from "@/lib/supabase/server";
import { getUserCollectionActivities } from "@/lib/services";


// Force dynamic rendering
export const dynamic = "force-dynamic";

export default async function CollectionsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch user's collections
  const collectionsResult = await getUserCollectionActivities(supabase, user.id, 20);
  const collections = collectionsResult.success ? collectionsResult.data : [];

  return (
    <>
      <div className="space-y-6">
        <PageHeader
        title="Your pods"
        actions={
          <Button asChild variant="secondary">
            <Link href="/collections/new">Make a pod</Link>
          </Button>
        }
      />

      {collections.length > 0 ? (
        <Card className="divide-y divide-card-border overflow-hidden">
          {collections.map((activity) => (
            <PodStandingRow key={activity.collection.id} activity={activity} />
          ))}
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12">
            <div className="text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-full bg-surface flex items-center justify-center">
                <CollectionIcon className="w-8 h-8 text-text-3" />
              </div>
              <div>
                <h3 className="text-lg font-display font-semibold text-text-1 mb-1">
                  You&apos;re not in a pod yet
                </h3>
                <p className="text-text-2 max-w-sm mx-auto">
                  Make one for the people you play with, or ask a friend for
                  their invite link.
                </p>
              </div>
              <Button asChild>
                <Link href="/collections/new">Make a pod</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      </div>
    </>
  );
}

function CollectionIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M16 2v2" />
      <path d="M7 22v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2" />
      <path d="M8 2v2" />
      <rect x="3" y="4" width="18" height="8" rx="1" />
      <path d="M12 12v2" />
      <circle cx="12" cy="17" r="1" />
    </svg>
  );
}
