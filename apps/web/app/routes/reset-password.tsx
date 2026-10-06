import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { resetPasswordSchema } from "@dtp/shared";
import { AuthCard } from "~/components/auth/auth-card";
import { Alert } from "~/components/ui/alert";
import { Button, ButtonLink } from "~/components/ui/button";
import { Field } from "~/components/ui/field";
import { useResetPassword } from "~/lib/auth";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import { seo } from "~/lib/seo";

export const meta = () => seo({ title: "Choose a new password", noindex: true });

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const reset = useResetPassword();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    if (form.get("password") !== form.get("confirm")) {
      return setErrors({ confirm: "Passwords don't match" });
    }
    const { data, errors: fieldErrors } = parseForm(resetPasswordSchema, {
      token,
      password: form.get("password"),
    });
    if (fieldErrors) {
      if (fieldErrors.token) setError("This reset link is invalid. Please request a new one.");
      return setErrors(fieldErrors);
    }
    setErrors({});
    try {
      const res = await reset.mutateAsync(data);
      setDone(res.message);
    } catch (err) {
      const { fields, message } = apiErrorToForm(err);
      setErrors(fields);
      setError(message);
    }
  }

  if (done) {
    return (
      <AuthCard title="Password updated">
        <Alert tone="success">{done}</Alert>
        <ButtonLink to="/sign-in" size="lg" className="mt-6 w-full">
          Sign in
        </ButtonLink>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      footer={
        <Link to="/forgot-password" className="font-semibold text-primary hover:underline">
          Request a new link
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number"
          error={errors.password}
          required
        />
        <Field
          label="Confirm new password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          error={errors.confirm}
          required
        />
        <Button type="submit" size="lg" loading={reset.isPending}>
          Update password
        </Button>
      </form>
    </AuthCard>
  );
}
