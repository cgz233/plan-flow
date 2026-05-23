import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: siteUrl ? new URL(siteUrl) : undefined,
  title: "PlanFlow - 计划管理",
  description: "按日期制定计划、标记完成状态、调整进度、自动顺延未完成任务",
  icons: {
    icon: "/brand/favicon.svg",
    apple: "/brand/logo-mark.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("planflow-theme");if(t){var m={"default":{"--background":"0 0% 100%","--foreground":"240 10% 3.9%","--card":"0 0% 100%","--card-foreground":"240 10% 3.9%","--popover":"0 0% 100%","--popover-foreground":"240 10% 3.9%","--primary":"240 5.9% 10%","--primary-foreground":"0 0% 98%","--secondary":"240 4.8% 95.9%","--secondary-foreground":"240 5.9% 10%","--muted":"240 4.8% 95.9%","--muted-foreground":"240 3.8% 46.1%","--accent":"240 4.8% 95.9%","--accent-foreground":"240 5.9% 10%","--destructive":"0 84.2% 60.2%","--destructive-foreground":"0 0% 98%","--border":"240 5.9% 90%","--input":"240 5.9% 90%","--ring":"240 5.9% 10%"},"ocean":{"--background":"210 20% 99%","--foreground":"210 70% 10%","--card":"210 20% 99%","--card-foreground":"210 70% 10%","--popover":"210 20% 99%","--popover-foreground":"210 70% 10%","--primary":"210 70% 45%","--primary-foreground":"0 0% 100%","--secondary":"210 20% 92%","--secondary-foreground":"210 30% 30%","--muted":"210 20% 92%","--muted-foreground":"210 30% 45%","--accent":"210 20% 92%","--accent-foreground":"210 30% 30%","--destructive":"0 84.2% 60.2%","--destructive-foreground":"0 0% 98%","--border":"210 20% 85%","--input":"210 20% 85%","--ring":"210 70% 45%"},"lavender":{"--background":"260 20% 99%","--foreground":"260 60% 10%","--card":"260 20% 99%","--card-foreground":"260 60% 10%","--popover":"260 20% 99%","--popover-foreground":"260 60% 10%","--primary":"260 60% 55%","--primary-foreground":"0 0% 100%","--secondary":"260 20% 92%","--secondary-foreground":"260 30% 30%","--muted":"260 20% 92%","--muted-foreground":"260 30% 45%","--accent":"260 20% 92%","--accent-foreground":"260 30% 30%","--destructive":"0 84.2% 60.2%","--destructive-foreground":"0 0% 98%","--border":"260 20% 85%","--input":"260 20% 85%","--ring":"260 60% 55%"},"pine":{"--background":"160 20% 99%","--foreground":"160 60% 10%","--card":"160 20% 99%","--card-foreground":"160 60% 10%","--popover":"160 20% 99%","--popover-foreground":"160 60% 10%","--primary":"160 60% 40%","--primary-foreground":"0 0% 100%","--secondary":"160 20% 92%","--secondary-foreground":"160 30% 30%","--muted":"160 20% 92%","--muted-foreground":"160 30% 40%","--accent":"160 20% 92%","--accent-foreground":"160 30% 30%","--destructive":"0 84.2% 60.2%","--destructive-foreground":"0 0% 98%","--border":"160 20% 85%","--input":"160 20% 85%","--ring":"160 60% 40%"},"cherry":{"--background":"340 20% 99%","--foreground":"340 65% 10%","--card":"340 20% 99%","--card-foreground":"340 65% 10%","--popover":"340 20% 99%","--popover-foreground":"340 65% 10%","--primary":"340 65% 55%","--primary-foreground":"0 0% 100%","--secondary":"340 20% 92%","--secondary-foreground":"340 30% 30%","--muted":"340 20% 92%","--muted-foreground":"340 30% 45%","--accent":"340 20% 92%","--accent-foreground":"340 30% 30%","--destructive":"0 84.2% 60.2%","--destructive-foreground":"0 0% 98%","--border":"340 20% 85%","--input":"340 20% 85%","--ring":"340 65% 55%"},"amber":{"--background":"25 20% 99%","--foreground":"25 75% 10%","--card":"25 20% 99%","--card-foreground":"25 75% 10%","--popover":"25 20% 99%","--popover-foreground":"25 75% 10%","--primary":"25 75% 50%","--primary-foreground":"0 0% 100%","--secondary":"25 20% 92%","--secondary-foreground":"25 30% 30%","--muted":"25 20% 92%","--muted-foreground":"25 30% 45%","--accent":"25 20% 92%","--accent-foreground":"25 30% 30%","--destructive":"0 84.2% 60.2%","--destructive-foreground":"0 0% 98%","--border":"25 20% 85%","--input":"25 20% 85%","--ring":"25 75% 50%"}};var c=m[t];if(c){var r=document.documentElement;for(var k in c)r.style.setProperty(k,c[k])}}}catch(e){}})()`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
