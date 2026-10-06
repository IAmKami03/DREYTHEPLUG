import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { forgotPasswordSchema } from "@dtp/shared";
import { AuthCard } from "~/components/auth/auth-card";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Field } from "~/components/ui/field";
import { useForgotPassword } from "~/lib/auth";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import { seo } from "~/lib/seo";

export const meta = () =>
  seo({ title: "Forgot password", path: "/forgot-password", noindex: true });

export default function ForgotPassword() {
  const forgot = useForgotPassword();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const { data, errors: fieldErrors } = parseForm(
      forgotPasswordSchema,
      new FormData(e.currentTarget),
    );
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      const res = await forgot.mutateAsync(data);
      setMessage({ tone: "success", text: res.message });
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage({ tone: "error", text: msg });
    }
  }

  return (
    <AuthCard
      title="Forgot your password?"
      subtitle="Enter your email and we'll send you a link to choose a new one."
      footer={
        <Link to="/sign-in" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          error={errors.email}
          required
        />
        <Button type="submit" size="lg" loading={forgot.isPending}>
          Send reset link
        </Button>
      </form>
    </AuthCard>
  );
}
