import { useState, type FormEvent } from "react";
import { useOutletContext } from "react-router";
import { changePasswordSchema, profileUpdateSchema } from "@dtp/shared";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Field } from "~/components/ui/field";
import { useChangePassword, useUpdateProfile } from "~/lib/account";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import type { AccountContext } from "./layout";

function ProfileForm() {
  const { user } = useOutletContext<AccountContext>();
  const update = useUpdateProfile();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const form = new FormData(e.currentTarget);
    // Keep an empty phone as "" so the server removes it.
    const { data, errors: fieldErrors } = parseForm(profileUpdateSchema, {
      name: form.get("name"),
      phone: form.get("phone") || undefined,
    });
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      await update.mutateAsync({ ...data, phone: data.phone ?? "" });
      setMessage({ tone: "success", text: "Your details have been saved." });
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage({ tone: "error", text: msg });
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5"
    >
      <h2 className="text-lg font-semibold">Your details</h2>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <Field
        label="Full name"
        name="name"
        autoComplete="name"
        defaultValue={user.name}
        error={errors.name}
      />
      <Field
        label="Email"
        name="email"
        type="email"
        value={user.email}
        readOnly
        hint="Contact us to change the email on your account."
      />
      <Field
        label="Phone (optional)"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={user.phone}
        error={errors.phone}
        hint="Filled in for you at checkout"
      />
      <div>
        <Button type="submit" loading={update.isPending}>
          Save details
        </Button>
      </div>
    </form>
  );
}

function PasswordForm() {
  const change = useChangePassword();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const formEl = e.currentTarget;
    const { data, errors: fieldErrors } = parseForm(changePasswordSchema, new FormData(formEl));
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      await change.mutateAsync(data);
      formEl.reset();
      setMessage({
        tone: "success",
        text: "Password changed. You've been signed out on your other devices.",
      });
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage({ tone: "error", text: msg });
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5"
    >
      <h2 className="text-lg font-semibold">Change password</h2>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <Field
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword}
      />
      <Field
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        error={errors.newPassword}
        hint="At least 8 characters, with a letter and a number"
      />
      <div>
        <Button type="submit" loading={change.isPending}>
          Change password
        </Button>
      </div>
    </form>
  );
}

export default function AccountDetails() {
  return (
    <>
      <h1 className="font-display text-2xl">Account details</h1>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ProfileForm />
        <PasswordForm />
      </div>
    </>
  );
}
