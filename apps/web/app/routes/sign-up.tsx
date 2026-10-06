import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { registerSchema } from "@dtp/shared";
import { AuthCard } from "~/components/auth/auth-card";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Field } from "~/components/ui/field";
import { useRegister } from "~/lib/auth";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import { safeRedirect } from "~/lib/redirect";
import { seo } from "~/lib/seo";

export const meta = () => seo({ title: "Create an account", path: "/sign-up", noindex: true });

export default function SignUp() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirectTo = safeRedirect(params.get("redirect"));
  const register = useRegister();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const { data, errors: fieldErrors } = parseForm(registerSchema, new FormData(e.currentTarget));
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      await register.mutateAsync(data);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage(msg);
    }
  }

  return (
    <AuthCard
      title="Create an account"
      subtitle="Track orders, download receipts and save your favourite gadgets."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to={`/sign-in?redirect=${encodeURIComponent(redirectTo)}`}
            className="font-semibold text-primary hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {message && <Alert tone="error">{message}</Alert>}
        <Field label="Full name" name="name" autoComplete="name" error={errors.name} required />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          error={errors.email}
          required
        />
        <Field
          label="Phone (optional)"
          name="phone"
          type="tel"
          autoComplete="tel"
          error={errors.phone}
          hint="For delivery updates"
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          error={errors.password}
          hint="At least 8 characters, with a letter and a number"
          required
        />
        <Button type="submit" size="lg" loading={register.isPending}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
