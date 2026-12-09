import type { Metadata } from "next";
import "./globals.css";
import AppLayout from "../components/app-layout";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "AI Meeting Copilot",
  description: "AI-powered meeting assistant",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
      <Suspense fallback={<div>Loading...</div>}>
  <AppLayout>
    {children}
  </AppLayout>
</Suspense>
      </body>
    </html>
  );
}