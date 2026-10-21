"use client";

import { Button } from "@headlessui/react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const ThemeSwitcher = () => {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const isDark = resolvedTheme === "dark";

  return (
    <Button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="inline-flex cursor-pointer items-center p-1 px-2 hover:bg-slate-100 hover:text-slate-950"
    >
      {mounted ? (isDark ? "DARK" : "LIGHT") : "THEME"}
    </Button>
  );
};

export default ThemeSwitcher;
