import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VYRA - Lossless metadata removal",
  description:
    "VYRA removes metadata from JPEG, PNG, and WebP images. Lossless mode keeps pixel data identical, verified by SHA-256.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
