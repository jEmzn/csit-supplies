"use client";

import { AUTH_TEXT, DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/constants/auth";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { ApiError, errorMessage } from "@/api/client";
import { homePathFor } from "@/lib/nav";
import { Wordmark } from "@/components/layout/Wordmark";
import { Button } from "@/components/ui/shadcn/button";
import { Card } from "@/components/ui/shadcn/card";
import { TextField } from "@/components/patterns/FormFields";
import { Alert } from "@/components/ui/shadcn/alert";
import { LoadingState } from "@/components/patterns/AsyncState";

/** S-01 เข้าสู่ระบบ */
export function LoginScreen() {
  const router = useRouter();
  const { user, status, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  useEffect(() => {
    if (status === "authed" && user) router.replace(homePathFor(user.role));
  }, [status, user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const errs: typeof fieldErrors = {};
    if (!email.trim()) errs.email = AUTH_TEXT.emailRequired;
    if (!password) errs.password = AUTH_TEXT.passwordRequired;
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    setSubmitting(true);
    try {
      const u = await login(email.trim(), password);
      router.replace(homePathFor(u.role));
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && err.details.length) {
        setFieldErrors({ email: err.fieldMessage("email"), password: err.fieldMessage("password") });
      }
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (status === "loading") return <LoadingState />;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="bg-primary-800 py-4">
        <div className="mx-auto max-w-6xl px-4">
          <Wordmark />
        </div>
        <div className="mt-4 h-1 bg-accent-500" aria-hidden />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <Card className="block p-6">
          <h1 className="text-2xl font-bold text-primary-800">{AUTH_TEXT.signIn}</h1>
          <p className="mb-5 mt-1 text-muted">{AUTH_TEXT.description}</p>

          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" data-testid="login-form">
            <TextField
              label={AUTH_TEXT.email}
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
              data-testid="login-email"
              id="login-email"
            />
            <TextField
              label={AUTH_TEXT.password}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              data-testid="login-password"
              id="login-password"
            />
            {formError && (
              <Alert variant="destructive" data-testid="login-error">
                {formError}
              </Alert>
            )}
            <Button type="submit" variant="default" loading={submitting} data-testid="login-submit" className="w-full">
              {AUTH_TEXT.signIn}
            </Button>
          </form>
        </Card>

        <section className="mt-6 rounded-lg border border-dashed border-primary-300 bg-primary-50/70 p-4" aria-label={AUTH_TEXT.demoAccounts}>
          <h2 className="text-sm font-bold text-primary-800">{AUTH_TEXT.demoAccountsHeading}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                data-testid={`demo-account-${a.email.split("@")[0]}`}
                onClick={() => {
                  setEmail(a.email);
                  setPassword(DEMO_PASSWORD);
                  setFormError(null);
                  setFieldErrors({});
                }}
                className="min-h-9 rounded-full border border-primary-300 bg-surface px-3 text-sm font-semibold text-primary-800 hover:bg-primary-100"
              >
                {a.label}
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
