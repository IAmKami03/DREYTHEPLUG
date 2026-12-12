import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { CircleCheck, LockKeyhole } from "lucide-react";
import { resetPasswordSchema } from "@dtp/shared";
import { AuthCard } from "~/components/auth/auth-card";
import { PasswordChecklist } from "~/components/auth/password-checklist";
import { Alert } from "~/components/ui/alert";
import { Button, ButtonLink } from "~/components/ui/button";
import { PasswordField } from "~/components/ui/password-field";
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
  const [password, setPassword] = useState("");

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
      <AuthCard title="Password updated" icon={CircleCheck}>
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
      subtitle="Pick something you haven't used here before."
      icon={LockKeyhole}
      footer={
        <Link to="/forgot-password" className="font-semibold text-primary hover:underline">
          Request a new link
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="error">{error}</Alert>}
        <PasswordField
          label="New password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          description={<PasswordChecklist password={password} />}
          required
        />
        <PasswordField
          label="Confirm new password"
          name="confirm"
          autoComplete="new-password"
          error={errors.confirm}
          required
        />
        <Button type="submit" variant="gradient" size="lg" loading={reset.isPending}>
          Update password
        </Button>
      </form>
    </AuthCard>
  );
}
