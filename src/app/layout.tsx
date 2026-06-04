import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TravelAgent AI — 你的 AI 出行助手",
  description: "不再打开携程、12306、地图。直接告诉 AI 你的出行需求，一切自动完成。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
