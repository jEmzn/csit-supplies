"use client";

import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ApiError, errorMessage } from "@/api/client";
import type { UpdateProfileRequest, User } from "@/api/types";
import { CardSection } from "@/components/patterns/PageSections";
import { TextField } from "@/components/patterns/FormFields";
import { Alert } from "@/components/ui/shadcn/alert";
import { Button } from "@/components/ui/shadcn/button";
import { LAYOUT_TEXT } from "@/constants/layout";
import { PROFILE_FIELD_LIMIT, PROFILE_TEXT } from "@/constants/profile";
import { useAuth } from "@/providers/AuthProvider";
import { useToast } from "@/providers/ToastProvider";

type ProfileErrors = Partial<Record<keyof UpdateProfileRequest, string>>;

function ProfileForm({ user }: { user: User }) {
  const { updateProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [position, setPosition] = useState(user.position ?? "");
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [submitError, setSubmitError] = useState("");
  const nextName = name.trim();
  const nextPosition = position.trim() || null;
  const originalPosition = user.position ?? null;
  const changed = nextName !== user.name || nextPosition !== originalPosition;

  const save = useMutation({
    mutationFn: updateProfile,
    onSuccess: (saved) => {
      setName(saved.name);
      setPosition(saved.position ?? "");
      toast.success(PROFILE_TEXT.saved);
    },
    onError: (problem) => {
      const fields: ProfileErrors = {};
      if (problem instanceof ApiError) {
        for (const { field, message } of problem.details) {
          if (field === "name" || field === "position") fields[field] = message;
        }
      }
      if (fields.name || fields.position) setErrors(fields);
      else setSubmitError(errorMessage(problem));
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!changed || save.isPending) return;
    setSubmitError("");
    if (!nextName) {
      setErrors({ name: PROFILE_TEXT.nameRequired });
      return;
    }
    setErrors({});
    save.mutate({
      ...(nextName !== user.name && { name: nextName }),
      ...(nextPosition !== originalPosition && { position: nextPosition }),
    });
  }

  return (
    <div className="mx-auto grid w-full max-w-xl gap-3 sm:gap-4">
      <h1 className="text-xl font-bold text-primary-800 sm:text-2xl">{LAYOUT_TEXT.profile}</h1>
      <CardSection>
        <form className="grid gap-4" aria-label={LAYOUT_TEXT.profile} noValidate onSubmit={submit}>
          <TextField
            id="profile-name"
            label={PROFILE_TEXT.name}
            autoComplete="name"
            required
            maxLength={PROFILE_FIELD_LIMIT}
            value={name}
            disabled={save.isPending}
            error={errors.name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
          />
          <TextField
            id="profile-position"
            label={PROFILE_TEXT.position}
            autoComplete="organization-title"
            maxLength={PROFILE_FIELD_LIMIT}
            value={position}
            disabled={save.isPending}
            error={errors.position}
            onChange={(event) => {
              setPosition(event.target.value);
              setErrors((current) => ({ ...current, position: undefined }));
            }}
          />
          <TextField id="profile-email" label={PROFILE_TEXT.email} type="email" value={user.email} readOnly className="bg-canvas text-muted" />
          {submitError && <Alert variant="destructive">{submitError}</Alert>}
          <div className="flex justify-end">
            <Button type="submit" disabled={!changed} loading={save.isPending}>{PROFILE_TEXT.save}</Button>
          </div>
        </form>
      </CardSection>
    </div>
  );
}

export function RequesterProfileScreen() {
  const { user } = useAuth();
  return user?.role === "REQUESTER" ? <ProfileForm key={user.id} user={user} /> : null;
}
