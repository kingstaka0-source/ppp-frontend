import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import AgentControlClient from "./AgentControlClient";

export const dynamic = "force-dynamic";

export default async function AgentControlPage() {
  const { userId } = await auth();

  if (!userId) redirect("/");

  const user = await currentUser();

  if (user?.publicMetadata?.role !== "admin") {
    redirect("/dashboard");
  }

  return <AgentControlClient />;
}
