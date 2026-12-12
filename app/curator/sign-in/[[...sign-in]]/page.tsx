import { SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function CuratorSignInPage() {
  const { userId } = await auth();

  if (userId) redirect("/curator");

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080c09] px-6 py-12 text-white">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/for-curators">
            <img
              src="/brand/logo.svg"
              alt="TuneReach"
              className="mx-auto h-12 w-auto"
            />
          </Link>

          <p className="mt-7 text-xs font-bold uppercase tracking-widest text-green-400">
            Curator Workspace
          </p>

          <h1 className="mt-3 text-3xl font-black">
            Welcome back, curator.
          </h1>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            Sign in to manage your playlists and music submissions.
          </p>
        </div>

        <div className="flex justify-center">
          <SignIn
            routing="path"
            path="/curator/sign-in"
            signUpUrl="/curator/sign-up"
            forceRedirectUrl="/curator"
            signUpForceRedirectUrl="/curator/claim"
          />
        </div>

        <Link
          href="/for-curators"
          className="mt-8 block text-center text-sm text-zinc-400 hover:text-green-400"
        >
          Back to TuneReach for Curators
        </Link>
      </div>
    </main>
  );
}