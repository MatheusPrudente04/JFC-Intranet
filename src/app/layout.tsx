import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Login Corporativo | Grupo JFC",
  description: "Acesso seguro para Admin, RH e demais áreas autorizadas.",
  icons: { icon: "/logo.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-[#0a1420] text-slate-900 antialiased">{children}</body>
    </html>
  );
}
