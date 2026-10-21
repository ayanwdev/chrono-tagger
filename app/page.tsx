"use client";

import { useState } from "react";
import Footer from "@/components/footer";
import CtrlButton from "@/components/timer/button";
import { Panel, type PanelSelection } from "@/components/panel";

const EMPTY_SELECTION: PanelSelection = {
  tagIds: [],
  bookIds: [],
  projectIds: [],
};

export default function Home() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [selection, setSelection] = useState<PanelSelection>(EMPTY_SELECTION);

  return (
    <main className="flex h-screen flex-col items-center justify-center">
      <div>
        <CtrlButton
          text="add"
          shortcut="ctrl+a"
          action={() => setPanelOpen(true)}
        />
      </div>
      <Panel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        value={selection}
        onChange={setSelection}
      />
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
