"use client";

import { usePathname } from "next/navigation";
import Down from "@/components/icons/down";
import { logout } from "@/lib/auth";
import Dropdown from "../dropdown";
import KbdShortcut from "../shortcut";
import ThemeSwitcher from "../theme-switcher";
import NavLink from "./link";
import { AuthGuard } from "../auth-guard";

const links = [
  { href: "/", text: "timer" },
  { href: "/tags", text: "tags" },
  { href: "/books", text: "books" },
  { href: "/projects", text: "projects" },
  { href: "/goals", text: "goals" },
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
          <Down />
        </span>
      }
    />
  );
};

const NavBar = () => {
  return (
    <nav className="fixed top-0 left-0 flex w-full justify-between">
      <section className="flex">
        <div className="flex items-center pr-2 uppercase">
          <span className="px-2">{"*"}</span>
          CHR-TAG
        </div>
        <div className="md:hidden">
          <NavDropdown />
        </div>
        <AuthGuard>
          <div className="hidden md:flex">
            {links.map((link) => (
              <NavLink key={link.href} href={link.href} text={link.text} />
            ))}
            <KbdShortcut text="shift+tab" />
          </div>
        </AuthGuard>
      </section>
      <section className="flex items-center">
        <KbdShortcut text="d" />
        <ThemeSwitcher />
        <div className="mx-1 hidden h-6 w-px bg-zinc-500 md:flex"></div>
        <AuthGuard fallback={<NavLink href="/auth" text="auth" />}>
          {() => (
            <Dropdown
              name={"USER"}
              links={[
                { href: "/profile", text: "view profile" },
                { href: "/account", text: "edit account" },
                { href: "/premium", text: "get premium", color: "yellow" },
              ]}
              buttons={[
                {
                  text: "sign out",
                  onClick: () => {
                    void logout();
                  },
                  color: "red",
                },
              ]}
            />
          )}
        </AuthGuard>
      </section>
    </nav>
  );
};

export default NavBar;
