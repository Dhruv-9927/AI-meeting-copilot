"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/api";

type Meeting = {
  id: string;
  title: string;
  status: string;
  created_at: string;
};

export default function MeetingsPage() {

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadMeetings() {

    setLoading(true);
    setError("");

    try {

      const data = await api<Meeting[]>("/meetings");
      setMeetings(data);

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : "Failed to load meetings"
      );

    } finally {

      setLoading(false);

    }
  }

  useEffect(() => {
    let active = true;
    api<Meeting[]>("/meetings").then(data => {
      if (active) { setMeetings(data); setLoading(false); }
    }).catch(err => {
      if (active) { setError(err instanceof Error ? err.message : 'Could not load meetings'); setLoading(false); }
    });
    return () => { active = false; };
  }, []);

  return (

    <div className="mx-auto max-w-5xl">

      <div className="flex items-center justify-between">

        <h1 className="text-3xl font-bold">
          Meetings
        </h1>

        <Link
          href="/meetings/new"
          className="rounded-lg bg-teal-700 px-4 py-2 text-white"
        >
          + New Meeting
        </Link>

      </div>

      <p className="mt-2 text-gray-500">
        View your recordings and meeting transcripts.
      </p>

      <button
        onClick={loadMeetings}
        disabled={loading}
        className="mt-5 rounded-lg border px-4 py-2"
      >
        Refresh
      </button>

      {loading && (
        <p className="mt-6">Loading meetings...</p>
      )}

      {error && (
        <p className="mt-6 text-red-500">{error}</p>
      )}

      {!loading && !error && meetings.length === 0 && (
        <p className="mt-6 text-gray-500">
          No meetings found. Create your first meeting.
        </p>
      )}

      {!loading && !error && (
        <div className="mt-6 space-y-4">

          {meetings.map((meeting) => (

            <Link
              key={meeting.id}
              href={`/meetings/${meeting.id}`}
              className="block rounded-xl border p-5 hover:bg-gray-50"
            >

              <div className="flex items-center justify-between">

                <h2 className="text-lg font-semibold">
                  {meeting.title}
                </h2>

                <span className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                  {meeting.status}
                </span>

              </div>

              <p className="mt-2 text-sm text-gray-500">
                {new Date(meeting.created_at).toLocaleString()}
              </p>

            </Link>

          ))}

        </div>
      )}

    </div>
  );
}
