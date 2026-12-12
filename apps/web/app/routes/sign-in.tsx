import { useNavigate, useSearchParams } from "react-router";
import { AuthCard } from "~/components/auth/auth-card";
import { SignInForm } from "~/components/auth/sign-in-form";
import { safeRedirect } from "~/lib/redirect";
import { seo } from "~/lib/seo";

export const meta = () => seo({ title: "Sign in", path: "/sign-in", noindex: true });

export default function SignIn() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirectTo = safeRedirect(params.get("redirect"));

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Sign in to see your orders, receipts and saved gadgets."
      tab={{ active: "sign-in", redirectTo }}
    >
      <SignInForm onSuccess={() => navigate(redirectTo, { replace: true })} />
    </AuthCard>
  );
}
