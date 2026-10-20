"use client";

const dotDelays = ["0s", "0.2s", "0.4s"];

const AuthChecking = () => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background text-foreground uppercase">
      <p className="flex items-baseline">
        <span>checking auth</span>
        <span className="ml-1 inline-flex">
          {dotDelays.map((delay) => (
            <span
              key={delay}
              className="auth-loading-dot"
              style={{ animationDelay: delay }}
            >
              .
            </span>
          ))}
        </span>
      </p>
    </div>
  );
};

export default AuthChecking;
