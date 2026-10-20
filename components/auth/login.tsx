"use client";

import {
  Button,
  Field,
  Fieldset,
  Input,
  Label,
  Legend,
} from "@headlessui/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import { AuthError, login as loginUser, type LoginData } from "@/lib/auth";

const labelClassName = "text-xs tracking-wide text-zinc-500 uppercase";

const inputClassName =
  "w-full border border-foreground/20 bg-transparent p-2 placeholder:text-zinc-500 focus:border-foreground/60";

const fieldClassName = "flex flex-col gap-1";

const Login = () => {
  const router = useRouter();
  const { setAuthBusy } = useAuth();
  const [login, setLogin] = useState<LoginData>({ email: "", password: "" });
  const [error, setError] = useState<AuthError | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setAuthBusy(true);
    setError(null);

    try {
      await loginUser(login);
      router.push("/");
    } catch (err) {
      setError(
        err instanceof AuthError
          ? err
          : new AuthError("unknown", "Something went wrong. Please try again."),
      );
    } finally {
      setPending(false);
      setAuthBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Fieldset className="flex flex-col gap-4">
        <Legend className="sr-only">Login</Legend>
        <Field className={fieldClassName}>
          <Label className={labelClassName}>email</Label>
          <Input
            type="email"
            autoComplete="email"
            required
            value={login.email}
            onChange={(event) =>
              setLogin((current) => ({
                ...current,
                email: event.target.value,
              }))
            }
            className={inputClassName}
          />
        </Field>
        <Field className={fieldClassName}>
          <Label className={labelClassName}>password</Label>
          <Input
            type="password"
            autoComplete="current-password"
            required
            value={login.password}
            onChange={(event) =>
              setLogin((current) => ({
                ...current,
                password: event.target.value,
              }))
            }
            className={inputClassName}
          />
        </Field>
        <Link
          href="/forgot"
          className="text-sm text-blue-500 uppercase hover:underline"
        >
          forgot password?
        </Link>
        {error ? (
          <p role="alert" className="text-sm text-red-500">
            {error.message}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={pending}
          className="cursor-pointer bg-zinc-800 p-2 uppercase hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "logging in..." : "login"}
        </Button>
      </Fieldset>
    </form>
  );
};

export default Login;
