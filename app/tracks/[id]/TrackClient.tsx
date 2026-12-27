"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

type TrackClientProps = {
  trackId: string;
};

type TrackResponse = {
  id: string;
  title?: string;
  name?: string;
  artists?: string[];
  durationMs?: number;
  genres?: string[];
  duration?: number;
  spotifyTrackId?: string | null;
  spotifyUrl?: string | null;
  albumName?: string | null;
  albumImageUrl?: string | null;
  matchCount?: number;
  matchesCount?: number;

  audioFeatures?: {
    energy?: number;
    danceability?: number;
    tempo?: number;
    valence?: number;
  } | null;
};

type MatchResponse = {
  id: string;
  trackId: string;
  playlistId: string;
  fitScore: number;
  explanation?: string | null;
  createdAt?: string;

  playlist: {
    id: string;
    name: string;
    spotifyPlaylistId?: string | null;
    genres?: string[];
    followers?: number;

    curator?: {
      id: string;
      name: string;
      email?: string | null;
      contactMethod?: string | null;
      consent?: boolean;
      languages?: string[];
      contactConfidence?: number | null;
      submissionUrl?: string | null;
      websiteUrl?: string | null;
      instagramUrl?: string | null;
      canEmail?: boolean;
      canSubmit?: boolean;
    } | null;
  } | null;
};

type SubmissionResponse = {
  id: string;
  trackId: string;
  playlistId: string;
  status: string;
  submittedAt?: string;
  track?: { id: string; title?: string } | null;
  playlist?: { id: string; name?: string } | null;
};
type PitchResponse = {
  id: string;
  matchId: string;
  subject: string;
  body: string;
  status: string;
  channel: string;
  sentTo?: string | null;

  deliveryStatus?:
    | "SENT"
    | "DELIVERED"
    | "DELIVERY_DELAYED"
    | "BOUNCED"
    | "COMPLAINED"
    | "FAILED"
    | "SUPPRESSED"
    | null;
  deliveredAt?: string | null;
  deliveryError?: string | null;

  openCount?: number;
  clickCount?: number;
  lastOpenedAt?: string | null;
  lastClickedAt?: string | null;

    match?: {
    id?: string;
    playlistId?: string;
    playlist?: {
      id: string;
      name?: string;
    } | null;
  } | null;
};

type GeneratePitchResponse = {
  ok?: boolean;
  pitch?: PitchResponse;
  error?: string;
  message?: string;
};

type ApiErrorResponse = {
  error?: string;
  message?: string;
};

function formatDuration(ms?: number) {
  if (!ms || Number.isNaN(ms)) {
    return "—";
  }

  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export default function TrackClient({ trackId }: TrackClientProps) {
  const { getToken } = useAuth();

  const [track, setTrack] = useState<TrackResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [matches, setMatches] = useState<MatchResponse[]>([]);
  const [selectedMatches, setSelectedMatches] = useState<string[]>([]);

  const [matching, setMatching] = useState(false);
  const [genreText, setGenreText] = useState("");
const [matchMessage, setMatchMessage] = useState("");

const [generatingMatchId, setGeneratingMatchId] = useState<string | null>(
  null,
);

const [generatedPitches, setGeneratedPitches] = useState<
  Record<string, PitchResponse>
>({});

const [pitchErrors, setPitchErrors] = useState<Record<string, string>>({});

const [campaignResult, setCampaignResult] = useState<{
  selected: number;
  eligible: number;
  generated: number;
  sent: number;
  skippedAlreadySent: number;
  skippedNoEmail: number;
  skippedFakeEmail: number;
  failed: number;
} | null>(null);

const [launchingCampaign, setLaunchingCampaign] = useState(false);

const [sendingPitchId, setSendingPitchId] = useState<string | null>(null);

const [sentPitchIds, setSentPitchIds] = useState<Record<string, boolean>>({});

const [sendErrors, setSendErrors] = useState<Record<string, string>>({});

const [expandedPitchIds, setExpandedPitchIds] = useState<Record<string, boolean>>({});

  const [submissionsByPlaylist, setSubmissionsByPlaylist] = useState<
    Record<string, SubmissionResponse>
  >({});
  const [submittingPlaylistId, setSubmittingPlaylistId] = useState<string | null>(null);
  const [submissionErrors, setSubmissionErrors] = useState<Record<string, string>>({});
  const [submissionsLoading, setSubmissionsLoading] = useState(true);
  const loadTrack = useCallback(async () => {
  setLoading(true);
  setError("");

  try {
    const token = await getToken();

    if (!token) {
      throw new Error("Could not get authentication token.");
    }

    // =====================================
    // LOAD TRACK
    // =====================================

    const response = await fetch(
      `${API_URL}/tracks/${encodeURIComponent(trackId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      },
    );

    const responseText = await response.text();

    let data: TrackResponse | ApiErrorResponse;

    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Server returned a non-JSON response (${response.status}).`,
      );
    }

    if (!response.ok) {
      const apiError = data as ApiErrorResponse;

      throw new Error(
        apiError.message ||
          apiError.error ||
          `Could not load track (${response.status}).`,
      );
    }

    setTrack(data as TrackResponse);
    setGenreText(((data as TrackResponse).genres ?? []).join(", "));

    // =====================================
    // LOAD MATCHES
    // =====================================

    let loadedMatches: MatchResponse[] = [];

    const matchesResponse = await fetch(
      `${API_URL}/matches?trackId=${encodeURIComponent(trackId)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      },
    );

    console.log("MATCHES STATUS:", matchesResponse.status);

    if (matchesResponse.ok) {
      const contentType =
        matchesResponse.headers.get("content-type") || "";

      if (contentType.includes("application/json")) {
        const matchesData = await matchesResponse.json();

        console.log("MATCHES RESPONSE:", matchesData);

        const list: MatchResponse[] = Array.isArray(matchesData)
  ? matchesData
  : Array.isArray(matchesData.matches)
    ? matchesData.matches
    : [];

loadedMatches = list;
setMatches(list);
      } else {
        console.warn("Matches endpoint returned non-JSON.");
        setMatches([]);
      }
    } else {
      console.warn(
        `Matches endpoint failed with status ${matchesResponse.status}`,
      );
      setMatches([]);
    }

    // LOAD INTERNAL CURATOR SUBMISSIONS
    setSubmissionsLoading(true);
    try {
      const submissionsResponse = await fetch(`${API_URL}/submissions/mine`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      if (!submissionsResponse.ok) {
        throw new Error(`Could not load submissions (${submissionsResponse.status}).`);
      }

      const submissionsData = await submissionsResponse.json();
      const existing: SubmissionResponse[] = Array.isArray(submissionsData.submissions)
        ? submissionsData.submissions
        : [];

      const byPlaylist: Record<string, SubmissionResponse> = {};
      for (const submission of existing) {
        const submissionTrackId = submission.trackId ?? submission.track?.id;
        const submissionPlaylistId = submission.playlistId ?? submission.playlist?.id;

        if (submissionTrackId === trackId && submissionPlaylistId) {
          byPlaylist[submissionPlaylistId] = submission;
        }
      }
      setSubmissionsByPlaylist(byPlaylist);
    } catch (submissionError) {
      console.error("Could not load curator submissions:", submissionError);
    } finally {
      setSubmissionsLoading(false);
    }
    // =====================================
    // LOAD EXISTING PITCHES + TRACKING
    // =====================================

    const pitchesResponse = await fetch(
      `${API_URL}/pitches?trackId=${encodeURIComponent(trackId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      },
    );

    console.log("PITCHES STATUS:", pitchesResponse.status);

    if (pitchesResponse.ok) {
      const pitchesData = await pitchesResponse.json();

      console.log("PITCHES RESPONSE:", pitchesData);

      const pitchList: PitchResponse[] = Array.isArray(pitchesData)
        ? pitchesData
        : [];

      const pitchesByMatch: Record<string, PitchResponse> = {};
const sentByPitchId: Record<string, boolean> = {};

// Link every current Match to its playlist.
const currentMatchIdByPlaylistId = new Map<string, string>();

for (const match of loadedMatches) {
  if (match.playlistId) {
    currentMatchIdByPlaylistId.set(
      match.playlistId,
      match.id,
    );
  }
}

for (const pitch of pitchList) {
  if (!pitch?.id || !pitch?.matchId) {
    continue;
  }

  const pitchPlaylistId =
    pitch.match?.playlistId ||
    pitch.match?.playlist?.id ||
    null;

  // When an old Match belongs to the same playlist,
  // show its pitch on the current Match card.
  const displayMatchId =
    pitchPlaylistId &&
    currentMatchIdByPlaylistId.get(pitchPlaylistId)
      ? currentMatchIdByPlaylistId.get(pitchPlaylistId)!
      : pitch.matchId;

  const existingPitch = pitchesByMatch[displayMatchId];

  if (
    !existingPitch ||
    (existingPitch.status !== "SENT" &&
      pitch.status === "SENT")
  ) {
    pitchesByMatch[displayMatchId] = pitch;
  }

  if (pitch.status === "SENT") {
    sentByPitchId[pitch.id] = true;
  }
}

      setGeneratedPitches(pitchesByMatch);
      setSentPitchIds(sentByPitchId);
    } else {
      console.warn(
        `Pitches endpoint failed with status ${pitchesResponse.status}`,
      );
    }
  } catch (err) {
    setTrack(null);

    setError(
      err instanceof Error ? err.message : "Could not load this track.",
    );
  } finally {
    setLoading(false);
  }
}, [getToken, trackId]);

       
async function submitToCurator(playlistId: string) {
  if (submittingPlaylistId || submissionsLoading || submissionsByPlaylist[playlistId]) {
    return;
  }

  setSubmittingPlaylistId(playlistId);
  setSubmissionErrors((current) => ({ ...current, [playlistId]: "" }));

  try {
    const token = await getToken();
    if (!token) {
      throw new Error("Could not get authentication token.");
    }

    const response = await fetch(`${API_URL}/submissions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ trackId, playlistId }),
    });

    const data = await response.json();

    if (response.status === 409) {
      const existingResponse = await fetch(`${API_URL}/submissions/mine`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (existingResponse.ok) {
        const existingData = await existingResponse.json();
        const existing = existingData.submissions?.find(
          (item: SubmissionResponse) =>
            (item.trackId ?? item.track?.id) === trackId &&
            (item.playlistId ?? item.playlist?.id) === playlistId,
        );
        if (existing) {
          setSubmissionsByPlaylist((current) => ({
            ...current,
            [playlistId]: existing,
          }));
          return;
        }
      }
      throw new Error("This track was already submitted to this playlist.");
    }

    if (!response.ok || !data.submission) {
      throw new Error(data.message || data.error || "Submission failed.");
    }

    setSubmissionsByPlaylist((current) => ({
      ...current,
      [playlistId]: data.submission as SubmissionResponse,
    }));
  } catch (err) {
    setSubmissionErrors((current) => ({
      ...current,
      [playlistId]: err instanceof Error ? err.message : "Submission failed.",
    }));
  } finally {
    setSubmittingPlaylistId(null);
  }
}
async function startMatching() {
  try {
    setMatching(true);
    setMatchMessage("");

    const token = await getToken();

    if (!token) {
      throw new Error("Could not get authentication token.");
    }

    if (!track) throw new Error("Track not found.");
    const genres = [...new Set(genreText.split(",").map((genre) => genre.trim()).filter(Boolean))];
    if (genres.length > 10 || genres.some((genre) => genre.length > 48)) {
      throw new Error("Enter up to 10 genres, each at most 48 characters.");
    }

    const response = await fetch(`${API_URL}/matches/queue`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        trackId,
        genres,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.message ||
          data.error ||
          "Unable to start matching.",
      );
    }

    const jobId = data.matchJob?.jobId;

    if (!jobId) {
      throw new Error("Matching started without a job ID.");
    }

    setSelectedMatches([]);
    setMatchMessage("Matching playlists...");

    const maxAttempts = 30;

for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
  await new Promise((resolve) => window.setTimeout(resolve, 2000));

  const pollingToken = await getToken();

  if (!pollingToken) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const jobResponse = await fetch(
    `${API_URL}/match-jobs/${encodeURIComponent(jobId)}`,
    {
      headers: {
        Authorization: `Bearer ${pollingToken}`,
      },
      cache: "no-store",
    },
  );

      const jobData = await jobResponse.json();

      if (!jobResponse.ok) {
        throw new Error(
          jobData.message ||
            jobData.error ||
            "Unable to check matching status.",
        );
      }

      if (jobData.job?.status === "SUCCEEDED") {
        setMatchMessage("Matching complete. Loading new results...");
        await loadTrack();
        setMatchMessage(jobData.job?.result?.created === 0
          ? "No relevant playlists found. Try adjusting your track genres."
          : "Playlist matches updated.");
        return;
      }

      if (jobData.job?.status === "FAILED") {
        throw new Error(
          jobData.job.lastError || "Playlist matching failed.",
        );
      }
    }

    throw new Error(
      "Matching is taking longer than expected. Refresh the page in a moment.",
    );
  } catch (err) {
    setMatchMessage(
      err instanceof Error
        ? err.message
        : "Unable to start matching.",
    );
  } finally {
    setMatching(false);
  }
}


/* EN DAARNA KOMT JOUW BESTAANDE FUNCTIE */

async function generatePitchForMatch(matchId: string) {
  try {
    setGeneratingMatchId(matchId);

    setPitchErrors((current) => ({
      ...current,
      [matchId]: "",
    }));

    const token = await getToken();

    if (!token) {
      throw new Error("Could not get authentication token.");
    }

    const response = await fetch(
      `${API_URL}/ai/generate-and-save-pitch`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          matchId,
          channel: "EMAIL",
        }),
      },
    );

    const responseText = await response.text();

    let data: GeneratePitchResponse;

    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Server returned a non-JSON response (${response.status}).`,
      );
    }

    if (!response.ok || !data.pitch) {
      throw new Error(
        data.message ||
          data.error ||
          "Could not generate this pitch.",
      );
    }

    setGeneratedPitches((current) => ({
      ...current,
      [matchId]: data.pitch as PitchResponse,
    }));
  } catch (err) {
    setPitchErrors((current) => ({
      ...current,
      [matchId]:
        err instanceof Error
          ? err.message
          : "Could not generate this pitch.",
    }));
  } finally {
    setGeneratingMatchId(null);
  }
}

async function sendPitch(pitchId: string) {
  try {
    setSendingPitchId(pitchId);

    setSendErrors((current) => ({
      ...current,
      [pitchId]: "",
    }));

    const token = await getToken();

    if (!token) {
      throw new Error("Could not get authentication token.");
    }

    const response = await fetch(
      `${API_URL}/pitches/${encodeURIComponent(pitchId)}/email`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      },
    );

    const responseText = await response.text();

    let data: {
      ok?: boolean;
      pitch?: PitchResponse;
      error?: string;
      message?: string;
    };

    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Server returned a non-JSON response (${response.status}).`,
      );
    }

    if (!response.ok || !data.pitch) {
      throw new Error(
        data.message ||
          data.error ||
          "Could not send this pitch.",
      );
    }

    setSentPitchIds((current) => ({
      ...current,
      [pitchId]: true,
    }));

    setGeneratedPitches((current) => ({
      ...current,
      [data.pitch!.matchId]: data.pitch as PitchResponse,
    }));
  } catch (err) {
    setSendErrors((current) => ({
      ...current,
      [pitchId]:
        err instanceof Error
          ? err.message
          : "Could not send this pitch.",
    }));
  } finally {
    setSendingPitchId(null);
  }
}

async function launchCampaign() {
  if (launchingCampaign) return;
  setLaunchingCampaign(true);

  try {
    if (selectedMatches.length === 0) {
      throw new Error("Select at least one playlist first.");
    }

    const token = await getToken();

    if (!token) {
      throw new Error("Could not get authentication token.");
    }

    const response = await fetch(
      `${API_URL}/pitches/launch-campaign`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          trackId,
          matchIds: selectedMatches,
        }),
      },
    );

    const responseText = await response.text();

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Server returned a non-JSON response (${response.status}).`,
      );
    }

    if (!response.ok) {
      throw new Error(
        data.message ||
          data.error ||
          "Could not launch campaign.",
      );
    }

    console.log("LAUNCH CAMPAIGN RESULT:", data);

    setCampaignResult({
  selected: selectedMatches.length,
  eligible: data.eligibleMatches ?? 0,
  generated: data.generated ?? 0,
  sent: data.sent ?? 0,
  skippedAlreadySent: data.skippedAlreadySent ?? 0,
  skippedNoEmail: data.skippedNoEmail ?? 0,
  skippedFakeEmail: data.skippedFakeEmail ?? 0,
  failed: data.failed ?? 0,
});

    setSelectedMatches([]);

    await loadTrack();
  } catch (err) {
  alert(
    err instanceof Error
      ? err.message
      : "Could not launch campaign.",
  );
} finally {
  setLaunchingCampaign(false);
}
} 

  useEffect(() => {
    void loadTrack();
  }, [loadTrack]);

  if (loading) {
    return (
      <main className="min-h-screen bg-black px-5 py-10 text-white">
        <div className="mx-auto flex min-h-[70vh] max-w-6xl items-center justify-center">
          <div className="text-center">
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-white/10 border-t-emerald-400" />

            <p className="mt-5 font-bold text-white/70">
              Loading track workspace…
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (error || !track) {
    return (
      <main className="min-h-screen bg-black px-5 py-10 text-white">
        <div className="mx-auto max-w-6xl">
          <Link
            href="/dashboard"
            className="inline-flex rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold transition hover:bg-white/10"
          >
            ← Back to dashboard
          </Link>

          <div className="mt-8 rounded-3xl border border-red-500/25 bg-red-500/10 p-7">
            <h1 className="text-2xl font-black">Failed to load track</h1>

            <p className="mt-3 text-sm text-red-300">
              {error || "Track not found."}
            </p>

            <button
              type="button"
              onClick={() => void loadTrack()}
              className="mt-6 cursor-pointer rounded-xl bg-white px-5 py-3 font-black text-black transition hover:bg-zinc-200"
            >
              Try again
            </button>
          </div>
        </div>
      </main>
    );
  }

  const title = track.title || track.name || "Untitled track";

  const artistNames =
    Array.isArray(track.artists) && track.artists.length > 0
      ? track.artists
      : [];

  const artists =
    artistNames.length > 0 ? artistNames.join(", ") : "Unknown artist";

  const initials = artistNames
    .map((artist) => artist.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const duration = track.durationMs ?? track.duration;
  const matchCount = track.matchCount ?? track.matchesCount ?? 0;

  const audio = track.audioFeatures;

const energy =
  typeof audio?.energy === "number"
    ? `${Math.round(audio.energy * 100)}%`
    : "Unavailable";

const danceability =
  typeof audio?.danceability === "number"
    ? `${Math.round(audio.danceability * 100)}%`
    : "Unavailable";

const tempo =
  typeof audio?.tempo === "number"
    ? `${Math.round(audio.tempo)} BPM`
    : "Unavailable";

const mood =
  typeof audio?.valence === "number"
    ? audio.valence >= 0.65
      ? "Positive"
      : audio.valence >= 0.4
        ? "Balanced"
        : "Dark"
    : "Unavailable";

const hasAudioFeatures =
  typeof audio?.energy === "number" &&
  typeof audio?.danceability === "number" &&
  typeof audio?.tempo === "number" &&
  typeof audio?.valence === "number";

    const spotifyUrl =
    track.spotifyUrl ||
    (track.spotifyTrackId
      ? `https://open.spotify.com/track/${track.spotifyTrackId}`
      : null);

  return (
    <main className="min-h-screen bg-black px-5 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <Link href="/dashboard" className="inline-flex shrink-0">
            <img
              src="/brand/logo.svg"
              alt="TuneReach"
              className="h-9 w-auto"
            />
          </Link>

          <nav className="flex shrink-0 flex-wrap items-center gap-2">
            <Link href="/dashboard" className="rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2 text-sm font-bold text-white/70 transition hover:bg-white/[0.10] hover:text-white">
              Dashboard
            </Link>
            <Link href="/tracks" className="rounded-xl border border-emerald-400/30 bg-emerald-400/15 px-3.5 py-2 text-sm font-black text-emerald-300 transition hover:bg-emerald-400/25">
              Tracks
            </Link>
            <Link href="/pitches" className="rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2 text-sm font-bold text-white/70 transition hover:bg-white/[0.10] hover:text-white">
              Pitches
            </Link>
            <Link href="/followups" className="rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2 text-sm font-bold text-white/70 transition hover:bg-white/[0.10] hover:text-white">
              Follow-ups
            </Link>
            <Link href="/curators" className="rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2 text-sm font-bold text-white/70 transition hover:bg-white/[0.10] hover:text-white">
              Curators
            </Link>
            <Link href="/campaigns" className="rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2 text-sm font-bold text-white/70 transition hover:bg-white/[0.10] hover:text-white">
              Campaigns
            </Link>
          </nav>
        </div>

        <section className="relative mt-7 overflow-hidden rounded-[32px] border border-white/10 bg-gradient-to-br from-zinc-950 via-zinc-950 to-emerald-950 p-7 shadow-2xl sm:p-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_42%)]" />

          <div className="relative grid gap-8 lg:grid-cols-[220px_1fr] lg:items-center">
            {track.albumImageUrl ? (
              <img
                src={track.albumImageUrl}
                alt={track.albumName || `${title} artwork`}
                className="aspect-square w-full rounded-[28px] border border-white/10 object-cover shadow-2xl"
              />
            ) : (
              <div className="flex aspect-square items-center justify-center rounded-[28px] border border-white/10 bg-gradient-to-br from-emerald-400 to-emerald-700 text-6xl font-black text-black shadow-2xl">
                {initials || "♪"}
              </div>
            )}

            <div>
              <p className="text-sm font-black uppercase tracking-[0.24em] text-emerald-400">
                Spotify campaign track
              </p>

              <h1 className="mt-4 text-4xl font-black leading-tight sm:text-6xl">
                {title}
              </h1>

              <p className="mt-4 text-lg text-white/60">{artists}</p>

              <div className="mt-7 flex flex-wrap gap-3">
                {spotifyUrl && (
                  <a
                    href={spotifyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-[#1ed760] px-6 py-3 font-black text-black transition hover:brightness-110"
                  >
                    <span>●</span>
                    Open on Spotify
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void loadTrack()}
                  className="cursor-pointer rounded-2xl border border-white/15 bg-white/5 px-6 py-3 font-black transition hover:bg-white/10"
                >
                  Refresh data
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Matches"
            value={String(matchCount)}
            description="Relevant playlists"
          />

          <MetricCard
            label="Duration"
            value={formatDuration(duration)}
            description="Track length"
          />

          <MetricCard
            label="Pitches"
            value={String(Object.keys(generatedPitches).length)}
            description="Pitch drafts"
          />

          <MetricCard
            label="Placements"
            value="0"
            description="Detected additions"
          />
        </section>

        <section className="mt-7 grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-white/10 bg-zinc-950 p-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-emerald-400">
                  Matching signals
                </p>

                <h2 className="mt-2 text-2xl font-black">
                  How TuneReach matches this track
                </h2>
              </div>

              <div className="rounded-2xl bg-white/5 px-4 py-3 text-2xl">
                🎚️
              </div>
            </div>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/35">
                  Playlist matches
                </p>
                <p className="mt-2 text-2xl font-black text-emerald-300">
                  {matchCount}
                </p>
                <p className="mt-1 text-xs leading-5 text-white/40">
                  Current matches stored for this track.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/35">
                  Track metadata
                </p>
                <p className="mt-2 text-sm font-black text-white">
                  Available
                </p>
                <p className="mt-1 text-xs leading-5 text-white/40">
                  Spotify track, artist, album and duration signals.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/35">
                  Playlist context
                </p>
                <p className="mt-2 text-sm font-black text-white">
                  Active
                </p>
                <p className="mt-1 text-xs leading-5 text-white/40">
                  Playlist genres, names, descriptions and matching rules.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/35">
                  Audio analysis
                </p>
                <p className={`mt-2 text-sm font-black ${hasAudioFeatures ? "text-emerald-300" : "text-white/55"}`}>
                  {hasAudioFeatures ? "Available" : "Unavailable"}
                </p>
                <p className="mt-1 text-xs leading-5 text-white/40">
                  {hasAudioFeatures
                    ? "Spotify audio features are included in matching."
                    : "Not used when Spotify audio features are unavailable."}
                </p>
              </div>
            </div>

            {hasAudioFeatures && (
              <div className="mt-6 space-y-5">
                <FeatureRow label="Energy" value={energy} />
                <FeatureRow label="Danceability" value={danceability} />
                <FeatureRow label="Tempo" value={tempo} />
                <FeatureRow label="Mood" value={mood} />
              </div>
            )}

            {!hasAudioFeatures && (
              <div className="mt-6 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.05] p-4">
                <p className="text-sm font-bold text-emerald-300">
                  Matching continues without audio features
                </p>
                <p className="mt-2 text-sm leading-6 text-white/45">
                  TuneReach does not estimate missing tempo, energy, danceability or mood.
                  Matching continues with the available metadata and playlist signals.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-white/10 bg-zinc-950 p-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-emerald-400">
                  Playlist matching
                </p>

                <h2 className="mt-2 text-2xl font-black">
                  Find the right curators
                </h2>
              </div>

              <div className="rounded-2xl bg-white/5 px-4 py-3 text-2xl">
                🎯
              </div>
            </div>

            {matchCount > 0 ? (
              <div className="mt-7 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-5">
                <p className="text-3xl font-black text-emerald-300">
                  {matchCount}
                </p>

                <p className="mt-1 text-sm text-white/55">
                  playlist matches are available for this track.
                </p>
              </div>
            ) : (
              <div className="mt-7 rounded-2xl border border-dashed border-white/15 bg-white/[0.025] p-6">
                <p className="font-bold">No matches generated yet</p>

                <p className="mt-2 text-sm leading-6 text-white/45">
                  Add or correct your genres, then select Save & Match to find relevant playlists.
                </p>
              </div>
            )}

            <div className="mt-6 space-y-2">
              <label htmlFor="track-genres" className="block text-sm font-bold text-white">Track genres</label>
              <input
                id="track-genres"
                value={genreText}
                disabled={matching}
                onChange={(event) => setGenreText(event.target.value)}
                placeholder="e.g. R&B, soul, jazz"
                className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-white outline-none focus:border-emerald-400"
                aria-describedby="track-genres-help"
              />
              <p id="track-genres-help" className="text-xs leading-5 text-white/55">
                {hasAudioFeatures ? "Add or correct your genres to improve matching." : "Add at least one genre so TuneReach can match without Spotify audio features."} Separate genres with commas. Holiday, Christmas and Xmas are supported.
              </p>
            </div>
            <button
  type="button"
  onClick={startMatching}
  disabled={matching || (!genreText.trim() && !hasAudioFeatures)}
  className="mt-6 w-full rounded-2xl bg-emerald-400 px-6 py-4 font-black text-black transition hover:bg-emerald-300 disabled:opacity-50"
>
  {matching ? "Matching..." : "Save & Match"}
</button>

{matchMessage && (
  <p className="mt-4 text-sm text-emerald-300">
    {matchMessage}
  </p>
)}

{matches.length > 0 && (
  <div className="mt-6 space-y-3">
    <div className="flex items-center justify-between">
      <h3 className="text-lg font-black">Top playlist matches</h3>

      <span className="text-sm text-white/40">
        Showing {showAllMatches ? matches.length : Math.min(matches.length, 10)} of {matches.length}
      </span>
    </div>

    {matches.length > 10 && (
      <button
        type="button"
        onClick={() => setShowAllMatches((current) => !current)}
        className="w-full rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm font-bold text-emerald-300 transition hover:bg-emerald-400/20"
      >
        {showAllMatches
          ? "Show fewer matches"
          : `Show all ${matches.length} matches`}
      </button>
    )}

    {(showAllMatches ? matches : matches.slice(0, 10)).map((match) => (
      <div
        key={match.id}
        className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"
      >
        {/* SELECT CHECKBOX */}
        {match.playlist?.curator?.canEmail ? (
          <div className="mb-4 flex items-center gap-3">
            <input
              type="checkbox"
              checked={selectedMatches.includes(match.id)}
              onChange={(event) => {
                if (event.target.checked) {
                  setSelectedMatches((current) =>
                    current.includes(match.id)
                      ? current
                      : [...current, match.id],
                  );
                } else {
                  setSelectedMatches((current) =>
                    current.filter((id) => id !== match.id),
                  );
                }
              }}
              className="h-5 w-5 cursor-pointer accent-emerald-400"
            />

            <span className="text-sm font-bold text-emerald-300">
              Select for campaign
            </span>
          </div>
        ) : (
          <div className="mb-4">
            <span className="text-sm font-bold text-white/40">
              {match.playlist?.curator?.canSubmit ? "Accepts in-app submissions" : "Manual contact only"}
            </span>
          </div>
        )}
        {/* PLAYLIST INFO */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h4 className="truncate font-black">
              {match.playlist?.name || "Untitled playlist"}
            </h4>

            <p className="mt-1 text-sm text-white/45">
              Curator: {match.playlist?.curator?.name || "Unknown"}
            </p>

            <p className="mt-1 text-sm text-white/45">
              {(match.playlist?.followers ?? 0).toLocaleString()} followers
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
              {match.playlist?.curator?.canEmail && (
                <span className="text-xs font-bold text-emerald-300">
                  Email available
                </span>
              )}

              {match.playlist?.curator?.submissionUrl && (
  <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-xs text-amber-300">
    Submission costs not verified
  </span>
)}
{match.playlist?.curator?.submissionUrl && (
                <span className="text-xs font-bold text-sky-300">
                  Submission link available
                </span>
              )}

              {match.playlist?.curator?.instagramUrl && (
                <span className="text-xs font-bold text-pink-300">
                  Instagram available
                </span>
              )}

              {match.playlist?.curator?.websiteUrl && (
                <span className="text-xs font-bold text-amber-300">
                  Curator website available
                </span>
              )}

              {!match.playlist?.curator?.canSubmit && !match.playlist?.curator?.canEmail &&
                !match.playlist?.curator?.submissionUrl &&
                !match.playlist?.curator?.instagramUrl &&
                !match.playlist?.curator?.websiteUrl && (
                  <span className="text-xs font-bold text-white/35">
                    No direct contact found
                  </span>
                )}
            </div>
            {Array.isArray(match.playlist?.genres) &&
              match.playlist.genres.length > 0 && (
                <p className="mt-2 text-xs text-white/35">
                  {match.playlist.genres.slice(0, 4).join(" • ")}
                </p>
              )}
          </div>

          <div className="text-right">
            <p className="text-xl font-black text-emerald-300">
  {Math.round(
    Math.min(
      100,
      Math.max(
        0,
        match.fitScore <= 1
          ? match.fitScore * 100
          : match.fitScore,
      ),
    ),
  )}
  %
</p> 

            <p className="mt-1 text-xs text-white/35">
              match score
            </p>
          </div>
        </div>

        {/* SPOTIFY LINK */}
        {match.playlist?.spotifyPlaylistId && (
          <a
            href={`https://open.spotify.com/playlist/${match.playlist.spotifyPlaylistId}`}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex text-sm font-bold text-emerald-300 hover:text-emerald-200"
          >
            Open playlist ↗
          </a>
        )}

        <div className="mt-3 flex flex-wrap gap-3">
          {match.playlist?.curator?.submissionUrl && (
            <a
              href={match.playlist.curator.submissionUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex text-sm font-bold text-sky-300 hover:text-sky-200"
            >
              Submit track ↗
            </a>
          )}

          {match.playlist?.curator?.instagramUrl && (
            <a
              href={match.playlist.curator.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex text-sm font-bold text-pink-300 hover:text-pink-200"
            >
              Instagram ↗
            </a>
          )}

          {match.playlist?.curator?.websiteUrl && (
            <a
              href={match.playlist.curator.websiteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex text-sm font-bold text-amber-300 hover:text-amber-200"
            >
              Visit website ↗
            </a>
          )}
        </div>

        {/* INTERNAL CURATOR SUBMISSION */}
        {match.playlist?.curator?.canSubmit && (
          <div className="mt-4 border-t border-white/10 pt-4">
            {submissionsByPlaylist[match.playlistId] ? (
              <span className="inline-flex rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-2 text-sm font-bold text-emerald-300">
                Submission: {submissionsByPlaylist[match.playlistId].status.replaceAll("_", " ")}
              </span>
            ) : (
              <button
                type="button"
                disabled={submissionsLoading || submittingPlaylistId !== null}
                onClick={() => void submitToCurator(match.playlistId)}
                className="rounded-xl bg-emerald-400 px-4 py-2 text-sm font-black text-black transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingPlaylistId === match.playlistId
                  ? "Submitting..."
                  : submissionsLoading
                    ? "Checking submissions..."
                    : "Submit to Curator"}
              </button>
            )}
            {submissionErrors[match.playlistId] && (
              <p className="mt-2 text-sm text-red-300">
                {submissionErrors[match.playlistId]}
              </p>
            )}
          </div>
        )}
        {/* AI PITCH */}
        {match.playlist?.curator?.canEmail && (
        <div className="mt-5 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={() => void generatePitchForMatch(match.id)}
            disabled={generatingMatchId === match.id}
            className="rounded-xl bg-emerald-400 px-5 py-3 text-sm font-black text-black transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {generatingMatchId === match.id
              ? "Generating pitch…"
              : generatedPitches[match.id]
                ? "Generate again"
                : "✨ Generate Pitch"}
          </button>

          {pitchErrors[match.id] && (
            <p className="mt-3 text-sm text-red-300">
              {pitchErrors[match.id]}
            </p>
          )}

          {generatedPitches[match.id] && (
            <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
                      {generatedPitches[match.id].status === "SENT"
                        ? "Sent pitch"
                        : "Saved draft"}
                    </span>

                    <span className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[11px] font-bold text-white/50">
                      {generatedPitches[match.id].channel}
                    </span>
                  </div>

                  <p className="mt-2 truncate text-sm font-black text-white/90">
                    {generatedPitches[match.id].subject}
                  </p>

                  {generatedPitches[match.id].status === "SENT" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="rounded-full border border-emerald-400/20 bg-black/20 px-3 py-1.5 text-xs font-bold text-emerald-300">
                        {generatedPitches[match.id].openCount ?? 0} Opens
                      </span>

                      <span className="rounded-full border border-sky-400/20 bg-black/20 px-3 py-1.5 text-xs font-bold text-sky-300">
                        {generatedPitches[match.id].clickCount ?? 0} Clicks
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedPitchIds((current) => ({
                      ...current,
                      [match.id]: !current[match.id],
                    }))
                  }
                  className="shrink-0 rounded-xl border border-white/10 bg-black/20 px-4 py-2 text-xs font-black text-white/70 transition hover:border-emerald-400/30 hover:text-emerald-300"
                >
                  {expandedPitchIds[match.id]
                    ? "Hide pitch details"
                    : "View pitch details"}
                </button>
              </div>

              {expandedPitchIds[match.id] && (
                <div className="mt-4 border-t border-emerald-400/15 pt-4">
                  <p className="text-sm text-white/45">Subject</p>

                  <p className="mt-1 font-black">
                    {generatedPitches[match.id].subject}
                  </p>

                  <p className="mt-5 text-sm text-white/45">Message</p>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-white/70">
                    {generatedPitches[match.id].body}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-3 text-xs">
                    <span className="rounded-full border border-white/10 bg-black/20 px-3 py-2 text-white/55">
                      {generatedPitches[match.id].status}
                    </span>

                    <span className="rounded-full border border-white/10 bg-black/20 px-3 py-2 text-white/55">
                      {generatedPitches[match.id].channel}
                    </span>
                  </div>

                  {generatedPitches[match.id].deliveryStatus && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <span
                        className={`rounded-full border px-3 py-2 text-xs font-bold ${
                          generatedPitches[match.id].deliveryStatus === "DELIVERED"
                            ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                            : generatedPitches[match.id].deliveryStatus === "SENT"
                              ? "border-sky-400/20 bg-sky-400/10 text-sky-300"
                              : generatedPitches[match.id].deliveryStatus === "DELIVERY_DELAYED"
                                ? "border-amber-400/20 bg-amber-400/10 text-amber-300"
                                : "border-red-400/20 bg-red-400/10 text-red-300"
                        }`}
                      >
                        {generatedPitches[match.id].deliveryStatus === "DELIVERED"
                          ? "Delivered"
                          : generatedPitches[match.id].deliveryStatus === "SENT"
                            ? "Sent"
                            : generatedPitches[match.id].deliveryStatus === "DELIVERY_DELAYED"
                              ? "Delayed"
                              : generatedPitches[match.id].deliveryStatus === "SUPPRESSED"
                                ? "Suppressed"
                                : generatedPitches[match.id].deliveryStatus === "BOUNCED"
                                  ? "Bounced"
                                  : generatedPitches[match.id].deliveryStatus === "COMPLAINED"
                                    ? "Complained"
                                    : "Failed"}
                      </span>

                      {generatedPitches[match.id].deliveryStatus === "DELIVERED" &&
                        generatedPitches[match.id].deliveredAt && (
                          <span className="text-xs text-emerald-300/70">
                            Delivered:{" "}
                            {new Date(
                              generatedPitches[match.id].deliveredAt!,
                            ).toLocaleString()}
                          </span>
                        )}
                    </div>
                  )}

                  {generatedPitches[match.id].deliveryError && (
                    <p className="mt-3 text-xs text-red-300">
                      Delivery error: {generatedPitches[match.id].deliveryError}
                    </p>
                  )}

                  {generatedPitches[match.id].status === "SENT" && (
                    <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
                      <div className="flex flex-wrap gap-3">
                        <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs font-bold text-emerald-300">
                          {generatedPitches[match.id].openCount ?? 0} Opens
                        </span>

                        <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-3 py-2 text-xs font-bold text-sky-300">
                          {generatedPitches[match.id].clickCount ?? 0} Clicks
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-white/40">
                        <p>
                          Last opened:{" "}
                          {generatedPitches[match.id].lastOpenedAt
                            ? new Date(
                                generatedPitches[match.id].lastOpenedAt!,
                              ).toLocaleString()
                            : "—"}
                        </p>

                        <p>
                          Last clicked:{" "}
                          {generatedPitches[match.id].lastClickedAt
                            ? new Date(
                                generatedPitches[match.id].lastClickedAt!,
                              ).toLocaleString()
                            : "—"}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="mt-5 border-t border-emerald-400/15 pt-5">
                    <button
                      type="button"
                      onClick={() =>
                        void sendPitch(generatedPitches[match.id].id)
                      }
                      disabled={
                        sendingPitchId === generatedPitches[match.id].id ||
                        sentPitchIds[generatedPitches[match.id].id] === true
                      }
                      className="rounded-xl bg-white px-5 py-3 text-sm font-black text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sendingPitchId === generatedPitches[match.id].id
                        ? "Sending pitch..."
                        : sentPitchIds[generatedPitches[match.id].id]
                          ? "Pitch sent"
                          : "Send Pitch"}
                    </button>

                    {sendErrors[generatedPitches[match.id].id] && (
                      <p className="mt-3 text-sm text-red-300">
                        {sendErrors[generatedPitches[match.id].id]}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>
    ))}

    {/* SELECTED CAMPAIGN SUMMARY */}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.035] p-5">
      <div>
        <p className="font-black">
          Selected playlists: {selectedMatches.length}
        </p>

        <p className="mt-1 text-sm text-white/40">
          {matches.filter((match) => match.playlist?.curator?.canEmail).length} of {matches.length} matches are email outreach candidates. Select eligible playlists to launch your campaign.
        </p>
      </div>

      <button
  type="button"
  onClick={() => void launchCampaign()}
  disabled={launchingCampaign || selectedMatches.length === 0}
  className="rounded-xl bg-emerald-400 px-6 py-3 font-black text-black transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40"
>
  🚀 Launch Selected Campaign
</button>
    </div>
  </div>
)}
          </div>
        </section>

        <section className="mt-7 rounded-3xl border border-white/10 bg-zinc-950 p-7">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <p className="text-sm font-bold text-emerald-400">
                Campaign workspace
              </p>

              <h2 className="mt-2 text-3xl font-black">
                Turn this track into a campaign
              </h2>

              <p className="mt-3 max-w-2xl leading-7 text-white/45">
                Generate personalized pitches, contact relevant curators and
                monitor opens, clicks and playlist placements.
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4">
              <p className="text-xs uppercase tracking-wide text-white/35">
                Track ID
              </p>

              <p className="mt-1 max-w-64 truncate text-sm font-bold">
                {track.id}
              </p>
            </div>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-3">
            <CampaignStep
              number="01"
              title="Generate matches"
              text="Find playlists that fit the track."
            />

            <CampaignStep
              number="02"
              title="Create pitches"
              text="Prepare personalized curator outreach."
            />

            <CampaignStep
              number="03"
              title="Launch campaign"
              text="Send and track the complete campaign."
            />
          </div>

          <button
  type="button"
  onClick={() => void launchCampaign()}
  disabled={launchingCampaign || selectedMatches.length === 0}
  className="mt-7 rounded-2xl bg-emerald-400 px-8 py-4 font-black text-black transition hover:bg-emerald-300 disabled:opacity-50"
>
  {launchingCampaign
    ? "🚀 Launching campaign..."
    : "🚀 Launch campaign →"}
</button>

{campaignResult && (
  <div className={`mt-6 rounded-3xl border p-6 ${
    campaignResult.sent === 0 && campaignResult.failed > 0
      ? "border-red-400/20 bg-red-400/10"
      : campaignResult.sent === 0 ||
        campaignResult.failed > 0 ||
        campaignResult.sent < campaignResult.selected
        ? "border-amber-400/20 bg-amber-400/10"
        : "border-emerald-400/20 bg-emerald-400/10"
  }`}>
    <h3 className={`text-2xl font-black ${
      campaignResult.sent === 0 && campaignResult.failed > 0
        ? "text-red-300"
        : campaignResult.sent === 0 ||
          campaignResult.failed > 0 ||
          campaignResult.sent < campaignResult.selected
          ? "text-amber-300"
          : "text-emerald-300"
    }`}>
      {campaignResult.eligible === 0
        ? "No eligible playlists"
        : campaignResult.sent === 0 && campaignResult.failed > 0
          ? "Campaign failed"
          : campaignResult.sent === 0
            ? "No emails sent"
            : campaignResult.failed > 0 ||
              campaignResult.sent < campaignResult.selected
              ? "Campaign partially completed"
              : "Campaign completed"}
    </h3>

    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <MetricCard
        label="Selected"
        value={String(campaignResult.selected)}
        description="Playlists"
      />

      <MetricCard
        label="Generated"
        value={String(campaignResult.generated)}
        description="Pitches"
      />

      <MetricCard
        label="Sent"
        value={String(campaignResult.sent)}
        description="Emails"
      />

      <MetricCard
        label="Failed"
        value={String(campaignResult.failed)}
        description="Errors"
      />
    </div>

    <div className="mt-6 space-y-2 text-sm text-white/60">
      <p>Already sent: {campaignResult.skippedAlreadySent}</p>
      <p>No email available: {campaignResult.skippedNoEmail}</p>
      <p>Skipped fake emails: {campaignResult.skippedFakeEmail}</p>
      <p>Eligible playlists: {campaignResult.eligible}</p>
    </div>
  </div>
)}

</section>
</div>
</main>
);
}

function MetricCard({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="rounded-3xl border border-white/10 bg-zinc-950 p-6">
      <p className="text-sm text-white/40">{label}</p>
      <p className="mt-3 text-4xl font-black">{value}</p>
      <p className="mt-2 text-sm text-white/35">{description}</p>
    </div>
  );
}

function FeatureRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-5 border-b border-white/10 pb-4 last:border-b-0">
      <span className="text-white/45">{label}</span>
      <span className="font-bold">{value}</span>
    </div>
  );
}

function CampaignStep({
  number,
  title,
  text,
}: {
  number: string;
  title: string;
  text: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5">
      <p className="font-black text-emerald-400">{number}</p>
      <h3 className="mt-3 text-lg font-black">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-white/40">{text}</p>
    </div>
  );
}
