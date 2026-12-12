import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Mail } from "lucide-react";
import { loginSchema, type PublicUser } from "@dtp/shared";
import { useLogin } from "~/lib/auth";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import { Field } from "../ui/field";
import { PasswordField } from "../ui/password-field";

export function SignInForm({ onSuccess }: { onSuccess: (user: PublicUser) => void }) {
  const login = useLogin();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const { data, errors: fieldErrors } = parseForm(loginSchema, new FormData(e.currentTarget));
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      const { user } = await login.mutateAsync(data);
      onSuccess(user);
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage(msg);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      {message && <Alert tone="error">{message}</Alert>}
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
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        error={errors.password}
        required
      />
      <div className="-mt-1 text-right">
        <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" variant="gradient" size="lg" loading={login.isPending}>
        Sign in
      </Button>
    </form>
  );
}
