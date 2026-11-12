const Check = ({
  className = "ml-auto h-3 w-3 shrink-0",
}: {
  className?: string;
}) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <path d="m5 13 4 4L19 7" />
  </svg>
);

export default Check;
