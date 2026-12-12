
"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

const messages: Record<string, string> = {
  verified: "Your Spotify playlist has been verified successfully.",
  "already-verified": "This playlist is already verified on your account.",
  "already-claimed": "This playlist is already claimed by another account.",
  "owner-mismatch": "The Spotify account you used does not own this playlist.",
  cancelled: "Spotify verification was cancelled.",
  "owner-unavailable": "Spotify owner information is unavailable.",
  "not-pending": "This claim is no longer pending verification.",
  "requires-review": "This playlist requires manual review before it can be claimed.",
};

export default function ClaimClient() {
  const { getToken, isSignedIn, isLoaded } = useAuth();
  const params = useSearchParams();

  const verification = params.get("spotifyVerification");
  const claimId = params.get("claimId");

  const [playlistUrl, setPlaylistUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function verifyWithSpotify() {
    const url = playlistUrl.trim();

    if (!url) {
      setError("Please enter your Spotify playlist URL.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Please sign in to TuneReach first.");
      }

      const response = await fetch(`${API}/curator-claims/prepare`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ playlistUrl: url }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.message || data.error || `Request failed (${response.status})`
        );
      }

      if (
        typeof data.url !== "string" ||
        !data.url.startsWith("https://accounts.spotify.com/authorize?")
      ) {
        throw new Error("Invalid Spotify authorization URL.");
      }

      window.location.assign(data.url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start Spotify verification."
      );
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#090b0a] px-5 py-12 text-white">
      <div className="mx-auto max-w-3xl">
                <header className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <a href="/for-curators">
            <img
              src="/brand/logo.svg"
              alt="TuneReach"
              className="h-10 w-auto max-w-[190px]"
            />
          </a>
          <a href="/curator" className="text-sm font-bold text-green-400">
            Curator Dashboard
          </a>
        </header>
<div className="mb-8">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#1ed760]">
            TuneReach Curator
          </p>

          <h1 className="mt-3 text-4xl font-black">
            Connect Your Spotify Playlist
          </h1>

          <p className="mt-4 text-zinc-400">
            Connect your Spotify playlist securely to TuneReach.
            Verify ownership to access your curator dashboard and
            manage music submissions.
          </p>
        </div>

        <section className="rounded-3xl border border-white/10 bg-zinc-950 p-7">
          {verification && (
            <div
              role="status"
              className={`mb-6 rounded-2xl border p-4 ${
                verification === "verified" ||
                verification === "already-verified"
                  ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                  : "border-amber-400/30 bg-amber-400/10 text-amber-200"
              }`}
            >
              <p>{messages[verification] || "Spotify verification returned an unknown result."}</p>

              {(verification === "verified" ||
                verification === "already-verified") && (
                <a
                  href="/curator"
                  className="mt-3 inline-block font-bold text-[#1ed760] underline"
                >
                  Open Curator Dashboard
                </a>
              )}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-red-300"
            >
              {error}
            </div>
          )}

          {!isLoaded ? (
            <p className="text-zinc-400">Checking account...</p>
          ) : !isSignedIn ? (
            <div className="space-y-5"><p className="text-zinc-300">
              Create your curator account or sign in to continue.
            </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/curator/sign-up"
                  className="rounded-full bg-[#1ed760] px-6 py-3 font-black text-black"
                >
                  Join as a Curator
                </a>
                <a
                  href="/curator/sign-in"
                  className="rounded-full border border-white/20 px-6 py-3 font-bold text-white"
                >
                  Curator Login
                </a>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void verifyWithSpotify();
              }}
            >
              <label
                htmlFor="spotify-playlist-url"
                className="block text-sm font-semibold text-zinc-300"
              >
                Spotify Playlist URL
              </label>

              <input
                id="spotify-playlist-url"
                type="url"
                value={playlistUrl}
                onChange={(event) => setPlaylistUrl(event.target.value)}
                placeholder="https://open.spotify.com/playlist/..."
                required
                disabled={loading}
                className="mt-3 w-full rounded-2xl border border-white/15 bg-[#111512] px-4 py-4 text-white outline-none placeholder:text-zinc-600 focus:border-[#1ed760] disabled:opacity-50"
              />

              <p className="mt-3 text-sm text-zinc-500">
                Paste the link to a Spotify playlist you own.
                Spotify will ask you to confirm your identity.
              </p>

              <button
                type="submit"
                disabled={loading || !playlistUrl.trim()}
                className="mt-7 rounded-2xl bg-[#1ed760] px-6 py-3 font-bold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Connecting to Spotify..." : "Verify with Spotify"}
              </button>
            </form>
          )}

          {claimId && verification === "verified" && (
            <p className="mt-5 text-xs text-zinc-600">
              Verification reference: {claimId}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
