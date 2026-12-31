"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { segment: "", label: "Overview" },
  { segment: "/evaluate", label: "Evaluate" },
  { segment: "/tracker", label: "Tracker" },
  { segment: "/research", label: "Research" },
];

export function ConceptTabs({ base }: { base: string }) {
  const pathname = usePathname();
  return (
    <nav className="tabs" aria-label="Concept sections">
      {TABS.map((tab) => {
        const href = `${base}${tab.segment}`;
        const active = tab.segment === "" ? pathname === base : pathname.startsWith(href);
        return (
          <Link key={tab.label} href={href} aria-current={active ? "page" : undefined}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
