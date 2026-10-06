import { Link, useNavigate, useSearchParams } from "react-router";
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
      title="Sign in"
      subtitle="Welcome back. Sign in to see your orders and saved items."
      footer={
        <>
          New to Dreytheplug?{" "}
          <Link
            to={`/sign-up?redirect=${encodeURIComponent(redirectTo)}`}
            className="font-semibold text-primary hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <SignInForm onSuccess={() => navigate(redirectTo, { replace: true })} />
    </AuthCard>
  );
}
