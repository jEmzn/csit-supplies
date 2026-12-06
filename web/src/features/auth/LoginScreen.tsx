"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { ApiError, errorMessage } from "@/api/client";
import { homePathFor } from "@/lib/nav";
import { Wordmark } from "@/components/AppShell";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { Alert, Spinner } from "@/components/ui/Feedback";

const DEMO_ACCOUNTS = [
  { label: "ผู้เบิก (อ.สมชาย)", email: "requester1@demo.local" },
  { label: "ผู้เบิก (อ.สมหญิง)", email: "requester2@demo.local" },
  { label: "เจ้าหน้าที่พัสดุ", email: "officer@demo.local" },
];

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
    if (!email.trim()) errs.email = "กรุณากรอกอีเมล";
    if (!password) errs.password = "กรุณากรอกรหัสผ่าน";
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

  if (status === "loading") return <Spinner />;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="bg-primary-800 py-4">
        <div className="mx-auto max-w-6xl px-4">
          <Wordmark />
        </div>
        <div className="mt-4 h-1 bg-accent-500" aria-hidden />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <div className="rounded-lg border border-line bg-surface p-6 shadow-card">
          <h1 className="text-2xl font-bold text-primary-800">เข้าสู่ระบบ</h1>
          <p className="mb-5 mt-1 text-muted">ระบบจัดการวัสดุภาควิชา สำหรับผู้เบิกและเจ้าหน้าที่พัสดุ</p>

          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" data-testid="login-form">
            <TextField
              label="อีเมล"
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
              label="รหัสผ่าน"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
              data-testid="login-password"
              id="login-password"
            />
            {formError && (
              <Alert tone="error" testId="login-error">
                {formError}
              </Alert>
            )}
            <Button type="submit" variant="primary" loading={submitting} data-testid="login-submit" className="w-full">
              เข้าสู่ระบบ
            </Button>
          </form>
        </div>

        <section className="mt-6 rounded-lg border border-dashed border-primary-300 bg-primary-50/70 p-4" aria-label="บัญชีสำหรับทดสอบ">
          <h2 className="text-sm font-bold text-primary-800">บัญชีสำหรับทดสอบ (รหัสผ่าน demo1234)</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                data-testid={`demo-account-${a.email.split("@")[0]}`}
                onClick={() => {
                  setEmail(a.email);
                  setPassword("demo1234");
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
