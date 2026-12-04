import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AegisVoice | Voice-Driven Agentic Emergency Dispatch',
  description: 'AI-Powered Multilingual Emergency Dispatch Dashboard with Gemini 2.5 Flash, Zero-Trust PII Masking, and Chaos Surge Rerouting.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          crossOrigin=""
        />
      </head>
      <body className="bg-[#070b12] text-slate-100 antialiased selection:bg-cyan-500 selection:text-white">
        {children}
      </body>
    </html>
  );
}
