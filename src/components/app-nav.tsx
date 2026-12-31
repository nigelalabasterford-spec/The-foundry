"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/library", label: "Library", glyph: "◧" },
  { href: "/compare", label: "Compare", glyph: "⇄" },
  { href: "/tracker", label: "Tracker", glyph: "◴" },
  { href: "/data", label: "Data", glyph: "⛁" },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppNav({
  email,
  displayName,
  logout,
}: {
  email: string;
  displayName: string;
  logout: () => Promise<void>;
}) {
  const pathname = usePathname();

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <Link href="/library" className="brand" aria-label="The Foundry home">
            <span className="brand-mark" aria-hidden="true" />
            The Foundry
          </Link>
          <nav className="nav" aria-label="Primary">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(pathname, link.href) ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="topbar-right">
            <span className="account-email" title={email}>
              {displayName || email}
            </span>
            <form action={logout} className="inline-form">
              <button type="submit" className="btn btn-ghost btn-sm">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <nav className="bottom-nav" aria-label="Primary mobile">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive(pathname, link.href) ? "page" : undefined}
          >
            <span className="glyph" aria-hidden="true">
              {link.glyph}
            </span>
            {link.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
