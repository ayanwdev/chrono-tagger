"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NavLink = ({ href, text }: { href: string; text: string }) => {
  const pathname = usePathname();
  const active =
    pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex items-center p-1 px-2 hover:bg-slate-100 hover:text-slate-950 ${active ? "bg-slate-100 text-slate-950" : ""}`}
    >
      {text.toUpperCase()}
    </Link>
  );
};

export default NavLink;
