"use client";

import { useEffect, useState } from "react";
import { checkBackendHealth } from "../lib/api";

export default function BackendStatus() {
  const [status, setStatus] = useState("Checking...");

  useEffect(() => {
    checkBackendHealth()
      .then((data) => {
        setStatus(
          data.status === "healthy"
            ? "Backend connected"
            : "Backend unhealthy"
        );
      })
      .catch(() => {
        setStatus("Backend disconnected");
      });
  }, []);

  return (
    <div className="rounded-lg border p-4">
      <h2 className="font-semibold">Backend Status</h2>
      <p>{status}</p>
    </div>
  );
}