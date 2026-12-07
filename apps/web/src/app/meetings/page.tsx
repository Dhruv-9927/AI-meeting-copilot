import Link from "next/link";

export default function Meetings() {
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">
          Meetings
        </h1>

        <Link
          href="/meetings/new"
          className="rounded-lg bg-teal-700 px-4 py-3 text-white hover:bg-teal-800"
        >
          + New Meeting
        </Link>
      </div>
    </div>
  );
}