"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";
import { api } from "../../../lib/api";

export default function NewMeetingPage() {

  const [title, setTitle] = useState("");
  const [audio, setAudio] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const router = useRouter();

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {

    e.preventDefault();
    setError("");

    if (loading) return;

    if (!title.trim() || !audio || !consent) {
      setError("Please complete all required fields.");
      return;
    }

    if (audio.size === 0 || audio.size > 25 * 1024 * 1024) {
      setError("Invalid file size. Maximum allowed is 25 MB.");
      return;
    }

    const extension = audio.name
      .split(".")
      .pop()
      ?.toLowerCase();

    if (
      !extension ||
      !["mp3", "wav", "m4a", "webm", "mp4"].includes(extension)
    ) {
      setError("Unsupported file format.");
      return;
    }

    setLoading(true);

    try {

      // Step 1: Create meeting

      const meeting = await api("/meetings", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          extension: extension,
          consent: true,
        }),
      });

      console.log("Meeting created:", meeting.id);

      // Step 2: Upload audio

      const { error: uploadError } = await supabase.storage
        .from("meeting-audio")
        .upload(meeting.audio_path, audio, {
          contentType: audio.type || undefined,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      console.log("Audio uploaded successfully");

      // Step 3: Create processing job

      await api(`/meetings/${meeting.id}/process`, {
        method: "POST",
      });

      console.log("Processing job created");

      // Step 4: Redirect

      router.push('/meetings/${meeting.id}');

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong"
      );

    } finally {

      setLoading(false);

    }
  }

  return (

    <div className="mx-auto max-w-2xl">

      <h1 className="text-3xl font-bold">
        Create Meeting
      </h1>

      <p className="mt-2 text-gray-500">
        Upload a meeting recording to get started.
      </p>

      <form
        className="mt-8 space-y-6"
        onSubmit={handleSubmit}
      >

        {/* Meeting title */}

        <div>

          <label className="block font-medium">
            Meeting Title
          </label>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter meeting title"
            className="mt-2 w-full rounded-lg border p-3"
            maxLength={200}
            disabled={loading}
            required
          />

        </div>

        {/* Audio file */}

        <div>

          <label className="block font-medium">
            Meeting Recording
          </label>

          <input
            type="file"
            accept=".mp3,.wav,.m4a,.webm,.mp4"
            onChange={(e) =>
              setAudio(e.target.files?.[0] || null)
            }
            className="mt-2 w-full rounded-lg border p-3"
            disabled={loading}
            required
          />

          {audio && (
            <p className="mt-2 text-sm text-gray-500">
              Selected: {audio.name}
            </p>
          )}

          <p className="mt-2 text-sm text-gray-500">
            Maximum file size: 25 MB
          </p>

        </div>

        {/* Consent checkbox */}

        <label className="flex items-start gap-3">

          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-1"
            disabled={loading}
            required
          />

          <span className="text-sm">
            I confirm that I have permission from the
            meeting participants to upload this recording
            for storage and AI processing.
          </span>

        </label>

        {/* Error message */}

        {error && (
          <p className="text-sm text-red-500">
            {error}
          </p>
        )}

        {/* Submit button - Step 68.4 */}

        <button
          type="submit"
          disabled={
            loading || !title.trim() || !audio || !consent
          }
          className="w-full rounded-lg bg-teal-700 p-3 text-white hover:bg-teal-800 disabled:opacity-50"
        >

          {loading ? "Uploading meeting..." : "Create Meeting"}

        </button>

      </form>

    </div>

  );
}