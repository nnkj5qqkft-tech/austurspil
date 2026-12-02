"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMe } from "@/lib/client";
import { SignInPrompt } from "@/components/game-dialogs";

export default function MyProfile() {
  const { me, loading } = useMe();
  const router = useRouter();
  React.useEffect(() => {
    if (me) router.replace(`/u/${me.username}`);
  }, [me, router]);
  if (!loading && !me) return <SignInPrompt title="Sign in to see your profile" />;
  return null;
}
