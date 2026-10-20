"use client";

import {
  Button,
  Checkbox,
  Field,
  Fieldset,
  Input,
  Label,
  Legend,
} from "@headlessui/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type SubmitEvent } from "react";
import { useAuth } from "@/components/auth-provider";
import Dropdown from "@/components/dropdown";
import Down from "@/components/icons/down";
import {
  AuthError,
  register as registerUser,
  type RegisterData,
  type WeekStart,
} from "@/lib/auth";
import { listTimezones } from "@/lib/list-timezone";

const weekStarts: WeekStart[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

const weekStartLabels: Record<WeekStart, string> = {
  mon: "monday",
  tue: "tuesday",
  wed: "wednesday",
  thu: "thursday",
  fri: "friday",
  sat: "saturday",
  sun: "sunday",
};

const subscribeToTimezone = () => () => {};

const getLocalTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const getServerTimezone = () => "";

const labelClassName = "text-xs tracking-wide text-zinc-500 uppercase";

const inputClassName =
  "w-full border border-foreground/20 bg-transparent p-2 placeholder:text-zinc-500 focus:border-foreground/60";

const fieldClassName = "flex flex-col gap-1";

const Register = () => {
  const router = useRouter();
  const { setAuthBusy } = useAuth();
  const [register, setRegister] = useState<RegisterData>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    timezone: "",
    weekStart: "mon",
    acceptedTerms: false,
  });
  const [error, setError] = useState<AuthError | null>(null);
  const [pending, setPending] = useState(false);
  const [timezones] = useState(listTimezones);
  const localTimezone = useSyncExternalStore(
    subscribeToTimezone,
    getLocalTimezone,
    getServerTimezone,
  );
  const timezone = register.timezone || localTimezone;

  const displayTimezone = (timezone: string) =>
    timezones.find((option) => option.value === timezone)?.label ?? timezone;

  const passwordsMatch = register.password === register.confirmPassword;

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!passwordsMatch || !register.acceptedTerms) {
      return;
    }

    setPending(true);
    setAuthBusy(true);
    setError(null);

    try {
      await registerUser({ ...register, timezone });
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
        <Legend className="sr-only">Register</Legend>
        <Field className={fieldClassName}>
          <Label className={labelClassName}>name</Label>
          <Input
            type="text"
            autoComplete="name"
            required
            minLength={1}
            maxLength={32}
            value={register.name}
            onChange={(event) =>
              setRegister((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            className={inputClassName}
          />
        </Field>
        <Field className={fieldClassName}>
          <Label className={labelClassName}>email</Label>
          <Input
            type="email"
            autoComplete="email"
            required
            value={register.email}
            onChange={(event) =>
              setRegister((current) => ({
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
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={register.password}
            onChange={(event) =>
              setRegister((current) => ({
                ...current,
                password: event.target.value,
              }))
            }
            className={inputClassName}
          />
        </Field>
        <Field className={fieldClassName}>
          <Label className={labelClassName}>confirm password</Label>
          <Input
            type="password"
            autoComplete="new-password"
            required
            value={register.confirmPassword}
            onChange={(event) =>
              setRegister((current) => ({
                ...current,
                confirmPassword: event.target.value,
              }))
            }
            className={inputClassName}
          />
          {register.confirmPassword && !passwordsMatch ? (
            <span className="text-xs text-red-500" aria-live="polite">
              passwords do not match
            </span>
          ) : null}
        </Field>
        <Field className={fieldClassName}>
          <Label className={labelClassName}>timezone</Label>
          <Dropdown
            className="border border-foreground/20 p-2"
            name={
              <span className="inline-flex items-center gap-1">
                {displayTimezone(timezone).toUpperCase()}
                <Down />
              </span>
            }
            buttons={timezones.map((option) => ({
              text: option.label,
              onClick: () =>
                setRegister((current) => ({
                  ...current,
                  timezone: option.value,
                })),
            }))}
          />
        </Field>
        <Field className={fieldClassName}>
          <Label className={labelClassName}>start of week</Label>
          <Dropdown
            className="border border-foreground/20 p-2"
            name={
              <span className="inline-flex items-center gap-1">
                {weekStartLabels[register.weekStart].toUpperCase()}
                <Down />
              </span>
            }
            buttons={weekStarts.map((day) => ({
              text: weekStartLabels[day],
              onClick: () =>
                setRegister((current) => ({ ...current, weekStart: day })),
            }))}
          />
        </Field>
        <Field className="flex items-center gap-2">
          <Checkbox
            name="terms"
            checked={register.acceptedTerms}
            onChange={(acceptedTerms) =>
              setRegister((current) => ({ ...current, acceptedTerms }))
            }
            className="flex size-4 shrink-0 cursor-pointer items-center justify-center border border-foreground/20 data-[checked]:bg-foreground"
          ></Checkbox>
          <Label className="text-sm text-zinc-500 uppercase">
            I accept the{" "}
            <Link href="/terms" className="text-blue-500 hover:underline">
              terms and conditions
            </Link>
          </Label>
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-red-500">
            {error.message}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={pending || !passwordsMatch || !register.acceptedTerms}
          className="cursor-pointer bg-zinc-800 p-2 uppercase hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "creating account..." : "register"}
        </Button>
      </Fieldset>
    </form>
  );
};

export default Register;
