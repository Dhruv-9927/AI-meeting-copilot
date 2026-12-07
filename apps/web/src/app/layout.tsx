import type { Metadata } from "next";
import "./globals.css";
import AppLayout from "../components/app-layout";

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
        <AppLayout>{children}</AppLayout>
      </body>
    </html>
  );
}