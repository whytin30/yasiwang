import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "听见单词",
  description: "听英式发音、翻面回忆并按遗忘曲线复习。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
