import { Suspense } from "react";
import AuthTabs from "@/components/auth/tabs";

const AuthFormFallback = () => (
  <main className="flex min-h-screen items-start justify-center px-4 pt-24 pb-24">
    <div className="w-full max-w-md">
      <div className="flex border border-b-0 border-foreground/20">
        <div className="flex-1 bg-foreground p-2 text-center text-background uppercase">
          login
        </div>
        <div className="flex-1 p-2 text-center text-foreground uppercase">
          register
        </div>
      </div>
      <div className="border border-foreground/20 p-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-xs tracking-wide text-zinc-500 uppercase">
              email
            </span>
            <div className="h-9 border border-foreground/20" />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs tracking-wide text-zinc-500 uppercase">
              password
            </span>
            <div className="h-9 border border-foreground/20" />
          </div>
          <div className="h-9 bg-zinc-800/50" />
        </div>
      </div>
    </div>
  </main>
);

export default function AuthPage() {
  return (
    <Suspense fallback={<AuthFormFallback />}>
      <AuthTabs />
    </Suspense>
  );
}
