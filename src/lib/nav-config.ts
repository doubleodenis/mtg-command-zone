import type { NavItem } from "@/components/layout";
import type { SubNavItem } from "@/components/layout";

/**
 * Main navigation items shown when logged in (personal dashboard)
 */
export const AUTHENTICATED_NAV: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Games", href: "/matches" },
  { label: "Decks", href: "/decks" },
  { label: "Pods", href: "/collections" },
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
