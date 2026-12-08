import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Find the right words",
  description: "Create thoughtful gift card messages for any occasion.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
