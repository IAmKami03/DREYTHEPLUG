import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Mail, Phone, UserRound } from "lucide-react";
import { registerSchema } from "@dtp/shared";
import { AuthCard } from "~/components/auth/auth-card";
import { PasswordChecklist } from "~/components/auth/password-checklist";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Field } from "~/components/ui/field";
import { PasswordField } from "~/components/ui/password-field";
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
  const [password, setPassword] = useState("");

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
      title="Create your account"
      subtitle="It takes a minute. Track orders, download receipts and save your favourite gadgets."
      tab={{ active: "sign-up", redirectTo }}
      footer={
        <>
          By creating an account you agree to our{" "}
          <Link to="/policies/terms" className="font-medium text-primary hover:underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link to="/policies/privacy" className="font-medium text-primary hover:underline">
            Privacy policy
          </Link>
          .
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        {message && <Alert tone="error">{message}</Alert>}
        <Field
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Ada Obi"
          icon={UserRound}
          error={errors.name}
          required
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          icon={Mail}
          error={errors.email}
          required
        />
        <Field
          label="Phone (optional)"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="0801 234 5678"
          icon={Phone}
          error={errors.phone}
          hint="For delivery updates"
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          description={<PasswordChecklist password={password} />}
          required
        />
        <Button type="submit" variant="gradient" size="lg" loading={register.isPending}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
