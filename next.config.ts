import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const siteOrigin = siteUrl ? new URL(siteUrl) : null;

const nextConfig: NextConfig = {
  experimental: siteOrigin
    ? {
        serverActions: {
          allowedOrigins: [siteOrigin.host],
        },
      }
    : undefined,
};

export default withNextIntl(nextConfig);
