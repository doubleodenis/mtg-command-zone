import type { NavItem } from "@/components/layout";
import type { SubNavItem } from "@/components/layout";

/**
 * Main navigation items shown when logged in (personal dashboard)
 */
export const getMainNav = (username: string | undefined): NavItem[] => [
  { label: "Home", href: "/" },
  { label: "Games", href: "/matches", alsoActiveOn: ["/match"] },
  { label: "Decks", href: "/decks" },
  { label: "Pods", href: "/collections" },
  ...(username ? [{ label: "Profile", href: `/player/${username}` }] : []),
];

/**
 * Sub-navigation items for collection detail pages
 */
export function getCollectionNavItems(collectionId: string): SubNavItem[] {
  return [
    { label: "Overview", href: `/collections/${collectionId}` },
    { label: "Games", href: `/collections/${collectionId}/matches` },
    { label: "Leaderboard", href: `/collections/${collectionId}/leaderboard` },
    { label: "Members", href: `/collections/${collectionId}/members` },
    { label: "Settings", href: `/collections/${collectionId}/settings` },
  ];
}
