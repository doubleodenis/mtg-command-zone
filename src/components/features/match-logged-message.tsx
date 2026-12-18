import type { MatchLoggedData, NotificationWithActor } from "@/types/notification";

const FORMAT_SHORT: Record<string, string> = { ffa: "FFA", "1v1": "1v1", pentagram: "Pentagram" };

function badge(text: string, tone: "plain" | "win" | "loss" = "plain") {
  const tones = {
    plain: "border-card-border text-text-2",
    win: "border-win-ring bg-win-subtle text-win",
    loss: "border-loss-ring text-loss",
  };
  return (
    <span
      key={text}
      className={`inline-flex items-center whitespace-nowrap rounded-[5px] border px-1.5 py-px text-xs font-medium ${tones[tone]}`}
    >
      {text}
    </span>
  );
}

/**
 * "Denis logged a game with you in Thursday pod", then the result as
 * badges: Won or who won, your commander, the format.
 */
export function MatchLoggedMessage({ notification }: { notification: NotificationWithActor }) {
  const data = notification.data as Partial<MatchLoggedData>;
  const actorName = notification.actor?.displayName || notification.actor?.username || "Someone";
  const winners = (data.winner_names ?? []).filter(Boolean);

  return (
    <>
      <span className="font-medium">{actorName}</span> logged a game with you
      {data.pod_name && (
        <>
          {" "}in <span className="font-medium">{data.pod_name}</span>
        </>
      )}
      <span className="mt-1 flex flex-wrap gap-1">
        {data.is_winner
          ? badge("Won", "win")
          : badge(winners.length > 0 ? `${winners.join(", ")} won` : "Loss", "loss")}
        {data.commander_name && badge(data.commander_name)}
        {data.format_slug && badge(FORMAT_SHORT[data.format_slug] ?? data.format_name ?? data.format_slug)}
      </span>
    </>
  );
}
