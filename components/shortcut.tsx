const KbdShortcut = ({ text }: { text: string }) => {
  return (
    <span className="hidden px-2 text-zinc-500 md:inline-flex md:items-center">
      {"[" + text.toUpperCase() + "]"}
    </span>
  );
};

export default KbdShortcut;
