"use client";

import Footer from "@/components/footer";
import CtrlButton from "@/components/timer/button";

export default function Home() {
  return (
    <main className="flex h-screen flex-col items-center justify-center">
      <div>
        <CtrlButton text="add" shortcut="ctrl+a" action={() => {}} />
      </div>
      <h1 className="py-20 text-center font-mono text-6xl md:text-8xl">
        01:23:45
      </h1>
      <div className="flex gap-2">
        <CtrlButton text="start" shortcut="ctrl+spc" action={() => {}} />
        <CtrlButton text="reset" shortcut="ctrl+s" action={() => {}} />
      </div>
      <Footer />
    </main>
  );
}
