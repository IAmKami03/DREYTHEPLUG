import { useEffect } from "react";
import { useNavigate } from "react-router";
import { LoaderCircle, LogOut } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { useLogout, useMe } from "~/lib/auth";
import { seo } from "~/lib/seo";

export const meta = () => seo({ title: "Your account", noindex: true });

/** Account home. Orders, addresses and wishlist pages arrive in Phase 4. */
export default function Account() {
  const navigate = useNavigate();
  const { data: user, isPending } = useMe();
  const logout = useLogout();

  // Signing out also clears the user; don't treat that as "please sign in".
  const signingOut = logout.isPending || logout.isSuccess;

  useEffect(() => {
    if (!isPending && !user && !signingOut) {
      navigate("/sign-in?redirect=/account", { replace: true });
    }
  }, [isPending, user, signingOut, navigate]);

  if (isPending || !user) {
    return (
      <Container className="flex justify-center py-20">
        <LoaderCircle
          className="size-8 animate-spin text-primary"
          aria-label="Loading your account"
        />
      </Container>
    );
  }

  return (
    <Container className="max-w-3xl py-12">
      <h1 className="font-display text-3xl">Hi, {user.name.split(" ")[0]}</h1>
      <dl className="mt-8 divide-y divide-line rounded-[var(--radius-card)] border border-line">
        <div className="flex justify-between gap-4 p-4">
          <dt className="text-sm text-muted">Email</dt>
          <dd className="text-sm font-medium">{user.email}</dd>
        </div>
        {user.phone && (
          <div className="flex justify-between gap-4 p-4">
            <dt className="text-sm text-muted">Phone</dt>
            <dd className="text-sm font-medium">{user.phone}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4 p-4">
          <dt className="text-sm text-muted">Member since</dt>
          <dd className="text-sm font-medium">
            {new Date(user.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
          </dd>
        </div>
      </dl>
      <Button
        variant="outline"
        className="mt-8"
        loading={logout.isPending}
        onClick={() =>
          logout.mutate(undefined, { onSettled: () => navigate("/", { replace: true }) })
        }
      >
        <LogOut className="size-4" aria-hidden="true" />
        Sign out
      </Button>
    </Container>
  );
}
