const DailyGoal = () => {
  return (
    <footer className="fixed inset-x-0 bottom-0 grid grid-cols-2 items-center gap-x-4 gap-y-2 bg-slate-950 px-4 py-3 text-xs text-slate-100 md:grid-cols-[1fr_minmax(0,70%)_1fr] md:gap-4 md:px-6">
      <span className="shrink-0 md:justify-self-start">DAILY GOAL 44%</span>
      <div className="order-3 col-span-2 flex w-full items-center gap-2 md:order-none md:col-span-1">
        <span className="shrink-0">2.7h</span>
        <div className="h-1.5 flex-1 overflow-hidden bg-zinc-800">
          <div className="h-full w-[44%] bg-slate-100" />
        </div>
        <span className="shrink-0">6h</span>
      </div>
      <span className="order-2 shrink-0 justify-self-end md:order-none">
        STREAK 7d (GOAL 30d)
      </span>
    </footer>
  );
};

export default DailyGoal;
