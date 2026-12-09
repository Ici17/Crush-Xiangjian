import type { Metadata, Viewport } from "next";
import "./tokens.css";
import "./globals.css";
import SiteFooter from "@/components/SiteFooter";
import PageTracker from "@/components/PageTracker";
import MotionProvider from "@/components/MotionProvider";
import { TOTAL_QUESTION_COUNT } from "@/lib/branchingQuestions";

// 题数取自唯一真源：校准题增减后 SEO 描述自动跟上，不会留下过时文案
const DESC = `${TOTAL_QUESTION_COUNT}道情境题，测出你的灵魂香气与本命香水。好友匹配、性格解读、香调雷达图——发现独属于你的嗅觉人格。`;

export const metadata: Metadata = {
  title: "Crush香鉴 | 你的灵魂，藏在哪种香气里",
  description: DESC,
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Crush香鉴",
  },
  openGraph: {
    title: "Crush香鉴 | 你的灵魂，藏在哪种香气里",
    description: DESC,
    type: "website",
    siteName: "Crush香鉴",
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "Crush香鉴 | 你的灵魂，藏在哪种香气里",
    description: `${TOTAL_QUESTION_COUNT}道情境题，测出你的灵魂香气与本命香水。`,
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#FAF3EA",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;600;700&family=Noto+Sans+SC:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        {/* 首页是静态预渲染，SSR HTML 固定输出「测香」内容。带 ?mode=scent|daily 直达时，
            在浏览器解析页面内容之前给 <html> 打标记，让 CSS 先隐藏测香块、显示对应
            tab 标题占位，避免「先出测香内容再切」的闪现。
            hydration 后由 app/page.tsx 移除该标记；必须同步执行，不能用 next/script。 */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var m = new URLSearchParams(window.location.search).get('mode');
                  if (m === 'scent' || m === 'daily') {
                    document.documentElement.setAttribute('data-home-mode', m);
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
        {/* Service Worker 注册 */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function(err) {
                    console.warn('SW registration failed:', err);
                  });
                });
              }
            `,
          }}
        />
      </head>
      <body className="antialiased flex flex-col min-h-screen">
        <PageTracker />
        <MotionProvider>{children}</MotionProvider>
        <SiteFooter />
      </body>
    </html>
  );
}
