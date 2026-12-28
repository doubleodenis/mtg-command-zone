"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavItem = {
  label: string;
  href: string;
  icon?: React.ReactNode;
  /** Other paths that belong to this tab */
  alsoActiveOn?: string[];
};

interface SidebarProps {
  items: NavItem[];
  className?: string;
}

/**
 * Vertical sidebar navigation for dashboard views.
 * Highlights the active route automatically.
 */
export function Sidebar({ items, className }: SidebarProps) {
  const pathname = usePathname();

  // Find the most specific matching item (longest href that matches)
  const activeHref = items
    .filter(item => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <aside className={cn("w-56 shrink-0", className)}>
      <nav className="flex flex-col gap-1 py-4">
        {items.map((item) => {
          const isActive = item.href === activeHref;
          
          return (
            <SidebarLink
              key={item.href}
              href={item.href}
              isActive={isActive}
              icon={item.icon}
            >
              {item.label}
            </SidebarLink>
          );
        })}
      </nav>
    </aside>
  );
}

interface SidebarLinkProps {
  href: string;
  children: React.ReactNode;
  isActive?: boolean;
  icon?: React.ReactNode;
}

function SidebarLink({ href, children, isActive, icon }: SidebarLinkProps) {
  return (
    <Link
      href={href}
      className={cn(
        "text-ui flex items-center gap-3 px-3 py-2 rounded-md transition-colors",
        isActive
          ? "bg-accent/20 text-accent border-l-2 border-accent font-semibold"
          : "text-text-2 hover:text-text-1 hover:bg-bg-overlay/50",
      )}
    >
      {icon && <span className="w-5 h-5 flex items-center justify-center">{icon}</span>}
      <span>{children}</span>
    </Link>
  );
}

interface TabNavProps {
  items: NavItem[];
  className?: string;
}

/** The tab for the page you're on, if it has one */
function activeTab(items: NavItem[], pathname: string): string | undefined {
  return items
    .filter((item) =>
      [item.href, ...(item.alsoActiveOn ?? [])].some(
        (href) => pathname === href || pathname.startsWith(href + "/"),
      ),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

function Tabs({ items, className }: TabNavProps) {
  const activeHref = activeTab(items, usePathname());
  return (
    <>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.href === activeHref ? "page" : undefined}
          className={cn(
            "text-ui whitespace-nowrap border-b-2 transition-colors",
            item.href === activeHref
              ? "text-accent border-accent"
              : "text-text-2 border-transparent hover:text-text-1 hover:border-card-border-hi",
            className,
          )}
        >
          {item.label}
        </Link>
      ))}
    </>
  );
}

/** The main tabs inside the top bar, on desktop */
export function InlineTabNav({ items, className }: TabNavProps) {
  return (
    <nav aria-label="Main" className={cn("h-full items-stretch gap-5", className)}>
      <Tabs items={items} className="flex items-center pt-0.5" />
    </nav>
  );
}

/** The main tabs in their own row below the top bar, on smaller screens */
export function TabNav({ items, className }: TabNavProps) {
  return (
    <nav aria-label="Main" className={cn("sticky top-12 z-40 border-b border-card-border bg-bg-surface", className)}>
      <div className="max-w-6xl md:mx-auto px-4">
        <div className="flex gap-6 overflow-x-auto scrollbar-hide">
          <Tabs items={items} className="py-3" />
        </div>
      </div>
    </nav>
  );
}
