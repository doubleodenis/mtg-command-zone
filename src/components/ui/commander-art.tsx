import { cn } from "@/lib/utils";
import { buildCommanderImageUrl } from "@/lib/scryfall/api";

interface CommanderArtProps {
  /** Commander card name; null shows the fallback */
  commanderName: string | null;
  /** Shown as initials when there's no commander */
  fallbackName?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A commander's Scryfall art crop, filling its box. Children render on top
 * of a bottom gradient, for names and tags. Size it with className.
 */
export function CommanderArt({
  commanderName,
  fallbackName,
  className,
  children,
}: CommanderArtProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md bg-bg-overlay",
        className,
      )}
    >
      {commanderName ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={buildCommanderImageUrl(commanderName, "art_crop")}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-[#2a2240] to-[#151a2a] font-display text-lg font-bold text-text-3">
          {(fallbackName ?? "?").slice(0, 2).toUpperCase()}
        </div>
      )}
      {children && (
        <>
          <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/10 to-transparent" />
          <div className="relative flex h-full flex-col justify-end p-1.5">
            {children}
          </div>
        </>
      )}
    </div>
  );
}
