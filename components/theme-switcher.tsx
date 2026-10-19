"use client";

import { Button } from "@headlessui/react";
import { useTheme } from "next-themes";

const ThemeSwitcher = () => {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="inline-flex cursor-pointer items-center p-1 px-2 hover:bg-slate-100 hover:text-slate-950"
    >
      {isDark ? "DARK" : "LIGHT"}
    </Button>
  );
};

export default ThemeSwitcher;
