"use client";

import { Button, Field, Input, Label } from "@headlessui/react";
import Link from "next/link";
import { useState, type SubmitEvent } from "react";

const labelClassName = "text-xs tracking-wide text-zinc-500 uppercase";

const inputClassName =
  "w-full border border-foreground/20 bg-transparent p-2 placeholder:text-zinc-500 focus:border-foreground/60";

const Forgot = () => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSent(true);
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-24">
      <div className="w-full max-w-md border border-foreground/20 p-6">
        <h1 className="mb-2 text-lg uppercase">reset password</h1>
        <p className="mb-6 text-xs leading-relaxed text-zinc-500">
          enter the email address for your account and we will send you a link
          to reset your password.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="flex flex-col gap-4">
            <Field className="flex flex-col gap-1">
              <Label className={labelClassName}>email</Label>
              <Input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClassName}
              />
            </Field>
            <Button
              type="submit"
              className="cursor-pointer bg-zinc-800 p-2 uppercase hover:bg-zinc-700"
            >
              send reset link
            </Button>
          </div>
        </form>
        <p
          role="status"
          aria-live="polite"
          className="mt-4 h-4 text-xs text-zinc-500 uppercase"
        >
          {sent ? `reset link sent to ${email}` : null}
        </p>
        <Link
          href="/auth"
          className="mt-2 inline-block text-xs text-zinc-500 normal-case hover:text-foreground"
        >
          back to login
        </Link>
      </div>
    </main>
  );
};

export default Forgot;
