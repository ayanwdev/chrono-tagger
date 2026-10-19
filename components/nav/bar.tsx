"use client";

import { usePathname } from "next/navigation";
import Dropdown from "../dropdown";
import KbdShortcut from "../shortcut";
import ThemeSwitcher from "../theme-switcher";
import NavLink from "./link";

const links = [
  { href: "/", text: "timer" },
  { href: "/goals", text: "goals" },
  { href: "/tags", text: "tags" },
  { href: "/books", text: "books" },
  { href: "/stats", text: "stats" },
];

const NavDropdown = () => {
  const pathname = usePathname();
  const activeLink =
    links.find(
      (link) =>
        pathname === link.href ||
        (link.href !== "/" && pathname.startsWith(`${link.href}/`)),
    ) ?? links[0];

  return (
    <Dropdown
      active
      links={links}
      name={
        <span className="inline-flex items-center gap-1">
          {activeLink.text.toUpperCase()}
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-3 w-3"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      }
    />
  );
};

const NavBar = () => {
  return (
    <nav className="fixed top-0 left-0 flex w-full justify-between">
      <section className="flex">
        <div className="flex items-center pr-2">
          <span className="px-2">{"*"}</span>
          CHR-TAG
        </div>
        <div className="md:hidden">
          <NavDropdown />
        </div>
        <div className="hidden md:flex">
          {links.map((link) => (
            <NavLink key={link.href} href={link.href} text={link.text} />
          ))}
          <KbdShortcut text="shift+tab" />
        </div>
      </section>
      <section className="flex items-center">
        <KbdShortcut text="d" />
        <ThemeSwitcher />
        <div className="mx-1 hidden h-6 w-px bg-zinc-500 md:flex"></div>
        <Dropdown
          name="ayanw"
          links={[
            { href: "/profile", text: "view profile" },
            { href: "/account", text: "edit account" },
            { href: "/premium", text: "get premium", color: "yellow" },
          ]}
          buttons={[{ text: "sign out", onClick: () => {}, color: "red" }]}
        />
      </section>
    </nav>
  );
};

export default NavBar;
