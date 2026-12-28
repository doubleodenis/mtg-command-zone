import { PageHeader, Section } from "@/components/layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function FaqPage() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="FAQ"
        description="How the core systems work: ratings, match claims, collections, and placeholders."
      />

      <Section title="Ratings">
        <Card>
          <CardHeader>
            <CardTitle>How is rating calculated?</CardTitle>
            <CardDescription>
              Ratings use one expected-score model for every format and table size.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-text-2">
            <p className="text-text-1">
              Formula: <span className="font-data">Δ Rating = K × (Actual − Expected) × BracketModifier</span>
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li><span className="text-text-1">Actual:</span> 1 for a win, 0 for a loss.</li>
              <li><span className="text-text-1">Expected:</span> win probability from table ratings using rating factors: <span className="font-data">10^(rating/400)</span>.</li>
              <li><span className="text-text-1">K Factor:</span> 32 (0-20 matches), 24 (21-50), 16 (51+).</li>
              <li><span className="text-text-1">Bracket Modifier:</span> <span className="font-data">1 + sign(gap) × |gap|^1.5 × 0.12</span>, where <span className="font-data">gap = avgOpponentBracket − playerBracket</span>.</li>
            </ul>

            <div className="rounded-md border border-card-border bg-bg-overlay p-4 space-y-2">
              <p className="font-medium text-text-1">Worked example (4-player FFA)</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Player rating: 1000, opponents: 1100 / 950 / 900.</li>
                <li>Player bracket: 2, opponent average bracket: 2.67.</li>
                <li>Player has 10 confirmed matches, so K = 32.</li>
                <li>
                  Expected ≈ 0.244 (from rating-factor share at the table).
                </li>
                <li>
                  Bracket modifier ≈ 1.07 (gap = 0.67).
                </li>
                <li>
                  If player wins: <span className="font-data">Δ ≈ 32 × (1 - 0.244) × 1.07 = +26</span> (rounded).
                </li>
              </ul>
            </div>

            <p>
              Two-Headed Dragon: each team plays at its average rating, and both players win or lose against the other teams.
            </p>
            <p>
              Pentagram: expected score includes all 5 players, not just your enemies. Two players who win together share the win, ½ each.
            </p>
          </CardContent>
        </Card>
      </Section>

      <Section title="Guest players">
        <Card>
          <CardHeader>
            <CardTitle>How do I get the games I played as a guest?</CardTitle>
            <CardDescription>
              Every pod keeps a list of its players. A guest is a pod player without an account yet.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-text-2">
            <ol className="list-decimal pl-5 space-y-1">
              <li>Ask someone in the pod for your invite link. They copy it from the pod&apos;s members page.</li>
              <li>Open the link while signed in. It shows the pod, your guest name and the commanders you played.</li>
              <li>Tap &quot;This is me&quot;. Every match you played as that guest moves to your account, and you join the pod.</li>
            </ol>
            <p>
              The commanders logged for you become decks in your collection, so you can add the full list later.
              Each link works once and only for that guest.
            </p>
          </CardContent>
        </Card>
      </Section>

      <Section title="Pods">
        <Card>
          <CardHeader>
            <CardTitle>How do collections and permissions work?</CardTitle>
            <CardDescription>
              Collections are named groups of matches with owner-controlled visibility and add rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-text-2">
            <ul className="list-disc pl-5 space-y-2">
              <li><span className="text-text-1">Visibility:</span> public collections are viewable by anyone; private collections return 404 for non-members.</li>
              <li><span className="text-text-1">Owner controls:</span> only owner can change settings and manage members.</li>
              <li><span className="text-text-1">Match add permission:</span> owner-only, any-member, or any-member-with-owner-approval.</li>
              <li><span className="text-text-1">Participant rule:</span> only someone who participated in a match can add it to a collection.</li>
              <li><span className="text-text-1">Approval flow:</span> with approval-required mode, submissions are pending until owner decision.</li>
            </ul>
            <p>
              Confirming a match updates both global rating and every collection-scoped rating that match belongs to.
            </p>
          </CardContent>
        </Card>
      </Section>

      <Section title="Placeholder decks">
        <Card>
          <CardHeader>
            <CardTitle>How does the placeholder deck system work?</CardTitle>
            <CardDescription>
              Placeholder decks keep match logging unblocked when a commander is unknown.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-text-2">
            <ol className="list-decimal pl-5 space-y-2">
              <li>At match creation, a slot can use the Unknown Deck placeholder.</li>
              <li>Later, a linked participant can update their own slot to the correct deck.</li>
              <li>Deck-based stats recalculate automatically after the update.</li>
            </ol>
            <p>
              This is designed to preserve quick match entry without losing long-term data quality.
            </p>
          </CardContent>
        </Card>
      </Section>
    </div>
  );
}
