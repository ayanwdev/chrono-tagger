"use client";

import type { User } from "firebase/auth";
import type { ReactNode } from "react";
import { useAuth } from "./auth-provider";

type AuthGuardProps = {
  children: ReactNode | ((user: User) => ReactNode);
  fallback?: ReactNode;
};

function AuthGuard({ children, fallback = null }: AuthGuardProps) {
  const { user } = useAuth();

  if (!user) {
    return <>{fallback}</>;
  }

  return <>{typeof children === "function" ? children(user) : children}</>;
}

export { AuthGuard };
