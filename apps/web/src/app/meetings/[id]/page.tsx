"use client";
import IntelligencePanel from  "@/components/intelligence/IntelligencePanel";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "../../../lib/api";

type Meeting = {
  id: string;
  title: string;
  status: string;
  created_at: string;
};

type Segment = {
  id: string;
  start_ms: number;
  end_ms: number;
  text: string;
  speaker_label: string | null;
};

function formatTime(ms: number) {

  const seconds = Math.floor(ms / 1000);

  const minutes = Math.floor(seconds / 60);

  const remaining = seconds % 60;

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export default function MeetingDetailsPage() {

  const params = useParams<{ id: string }>();

  const id = params.id;

  const [meeting, setMeeting] = useState<Meeting | null>(null);

  const [segments, setSegments] = useState<Segment[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  useEffect(() => {

    if (!id) return;

    let active = true;

    let timer: ReturnType<typeof setTimeout>;

    async function loadMeeting() {

      try {

        const [meetingData, segmentData] = await Promise.all([
          api(`/meetings/${id}`),
          api(`/meetings/${id}/segments`),
        ]);

        if (!active) return;

        setMeeting(meetingData);
        setSegments(segmentData);
        setError("");

        if (
          meetingData.status === "uploaded" ||
          meetingData.status === "processing"
        ) {
          timer = setTimeout(loadMeeting, 5000);
        }

      } catch (err) {

        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : "Failed to load meeting"
        );

      } finally {

        if (active) {
          setLoading(false);
        }

      }
    }

    loadMeeting();

    return () => {

      active = false;
      clearTimeout(timer);

    };

  }, [id]);
  function jumpToEvidence(id: string) {  document.getElementById("segment-" + id)?.scrollIntoView({    behavior: "smooth", block: "center"  }); }


  if (loading) {

    return <p>Loading meeting...</p>;

  }

  if (error || !meeting) {

    return (

      <div>

        <Link href="/meetings">
          ← Back to meetings
        </Link>

        <p className="mt-4 text-red-500">
          {error || "Meeting not found"}
        </p>

      </div>

    );

  }

  return (

    <div className="mx-auto max-w-5xl">

      <Link
        href="/meetings"
        className="text-teal-700"
      >
        ← Back to meetings
      </Link>

      <h1 className="mt-5 text-3xl font-bold">
        {meeting.title}
      </h1>

      <p className="mt-2 text-gray-500">
        {new Date(meeting.created_at).toLocaleString()}
      </p>

      <div className="mt-5 rounded-xl border p-4">

        <p className="font-medium">
          Status: {meeting.status}
        </p>

        {meeting.status === "uploaded" && (
          <p className="mt-2 text-gray-500">
            Recording uploaded. Waiting for processing.
          </p>
        )}

        {meeting.status === "processing" && (
          <p className="mt-2 text-blue-600">
            AI is transcribing your recording...
          </p>
        )}

        {meeting.status === "failed" && (
          <p className="mt-2 text-red-500">
            Transcription failed.
          </p>
        )}

        {meeting.status === "recording" && (
          <p className="mt-2 text-gray-500">
            Recording upload has not completed.
          </p>
        )}

        {meeting.status === "ready" && (
          <p className="mt-2 text-green-600">
            Transcription completed successfully.
          </p>
        )}

      </div>

      <h2 className="mt-8 text-2xl font-semibold">
        Transcript
      </h2>

      {segments.length === 0 && (

        <p className="mt-4 text-gray-500">

          {meeting.status === "ready"
            ? "No speech segments were found."
            : "Transcript is not available yet."}

        </p>

      )}

      <div className="mt-5 space-y-4">

        {segments.map((segment) => (

          <div
          id={"segment-" + segment.id}


            key={segment.id}
            className="rounded-xl border p-4"
          >

            <div className="flex items-center gap-3">

              <span className="text-sm font-medium text-teal-700">
                {formatTime(segment.start_ms)}
                {" - "}
                {formatTime(segment.end_ms)}
              </span>

              <span className="text-sm text-gray-500">
                {segment.speaker_label || "Unknown speaker"}
              </span>

            </div>

            <p className="mt-3 leading-relaxed">
              {segment.text}
            </p>

          </div>

        ))}

      </div>
      {/* 👇 ADD THIS BLOCK HERE */}
      {meeting.status === "ready" && (
        <IntelligencePanel
          key={meeting.id}
          meetingId={meeting.id}
          segments={segments}
          onEvidenceClick={jumpToEvidence}
        />
      )}

    </div>
  );
}