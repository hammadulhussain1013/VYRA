import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VYRA - Your photos, your business",
  description:
    "See the hidden labels travelling with your photos, remove them, and keep every pixel exactly as it was. Everything runs in your browser, so your files stay yours.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
