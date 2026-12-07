"use client";

import { useState } from "react";

export default function NewMeetingPage() {
  const [title, setTitle] = useState("");
  const [audio, setAudio] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);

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
        onSubmit={(e) => e.preventDefault()}
      >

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
            required
          />
        </div>

        <div>
          <label className="block font-medium">
            Meeting Recording
          </label>

          <input
            type="file"
            accept="audio/*,video/webm,video/mp4"
            onChange={(e) =>
              setAudio(e.target.files?.[0] || null)
            }
            className="mt-2 w-full rounded-lg border p-3"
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

        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-1"
            required
          />

          <span className="text-sm">
            I confirm that I have permission from the
            meeting participants to upload this recording
            for storage and AI processing.
          </span>
        </label>

        <button
          type="submit"
          disabled={!title.trim() || !audio || !consent}
          className="w-full rounded-lg bg-teal-700 p-3
                     text-white hover:bg-teal-800
                     disabled:opacity-50"
        >
          Create Meeting
        </button>

      </form>
    </div>
  );
}