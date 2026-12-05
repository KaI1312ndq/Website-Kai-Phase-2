import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Be_Vietnam_Pro } from "next/font/google";
import NextTopLoader from "nextjs-toploader";
import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import "./globals.css";
import SmoothScroll from "@/components/SmoothScroll";
import NoiseOverlay from "@/components/NoiseOverlay";
import Analytics from "@/components/Analytics";
import PageviewTracker from "@/components/PageviewTracker";
import ThemeProvider, { THEME_INIT_SCRIPT } from "@/components/theme/ThemeProvider";
import LeadPopup from "@/components/LeadPopup";
import PageTransition from "@/components/PageTransition";
import { CartProvider } from "@/components/cart/CartContext";
import CartDrawer from "@/components/cart/CartDrawer";
import AdminFAB from "@/components/AdminFAB";
import { SITE_URL, PERSON_NAME, PERSON_EMAIL, PERSON_PHONE, PERSON_SAME_AS, personLd, personRef, websiteLd } from "@/lib/site-identity";

// Clerk - use official dark baseTheme + site-palette overrides for proper contrast
const clerkAppearance = {
  baseTheme: dark,
  variables: {
    colorPrimary: "#146ef5",
    colorBackground: "#0a1438",
    colorText: "#ffffff",
    colorTextSecondary: "var(--st-72)",
    colorInputBackground: "var(--st-04)",
    colorInputText: "#ffffff",
    colorDanger: "#ff5a72",
    colorSuccess: "#5fffaa",
    colorWarning: "#ffd479",
    borderRadius: "0.75rem",
    fontFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
  },
  elements: {
    // Sign-in / Sign-up card
    card: "dark-section shadow-2xl border border-white/10",
    headerTitle: "text-white",
    headerSubtitle: "text-white/75",
    socialButtonsBlockButton: "border-white/15 hover:bg-white/[0.06] text-white",
    socialButtonsBlockButtonText: "text-white font-medium",
    dividerLine: "bg-white/15",
    dividerText: "text-white/60",
    formFieldLabel: "text-white",
    formFieldInput: "bg-white/[0.04] border-white/15 text-white placeholder:text-white/35",
    formButtonPrimary:
      "bg-gradient-to-r from-[#146ef5] to-[#7a3dff] hover:opacity-95 transition-opacity shadow-lg shadow-[#146ef5]/30",
    footerActionText: "text-white/70",
    footerActionLink: "text-[#7da9ff] hover:text-white font-semibold",
    identityPreviewText: "text-white",
    identityPreviewEditButton: "text-[#7da9ff]",

    // UserButton popover (avatar dropdown) - dark-section vì Clerk popover nền tối, text trắng
    userButtonPopoverCard: "dark-section shadow-2xl border border-white/10",
    userButtonPopoverActionButton: "hover:bg-white/[0.06]",
    userButtonPopoverActionButtonText: "text-white",
    userButtonPopoverActionButtonIcon: "text-white/70",
    userPreviewMainIdentifier: "text-white font-semibold",
    userPreviewSecondaryIdentifier: "text-white/65",

    // UserProfile (embedded /account/profile page)
    navbarButton: "text-white/75 hover:text-white",
    navbarButton__active: "text-white bg-white/[0.06]",
    navbarButtonText: "text-white",
    pageHeader: "text-white",
    pageScrollBox: "bg-transparent",
    profileSectionTitle: "text-white",
    profileSectionTitleText: "text-white",
    profileSectionContent: "text-white",
    profileSectionPrimaryButton: "text-[#7da9ff] hover:text-white",
    accordionTriggerButton: "text-white hover:bg-white/[0.04]",
    breadcrumbsItem: "text-white/65",
    breadcrumbsItem__currentPage: "text-white",
    badge: "bg-white/[0.08] text-white border border-white/15",
    menuButton: "text-white/70 hover:text-white",
  },
};

// Reduced weights to cut critical font requests in half (was 5+4 = 9 weights  3+2 = 5)
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
  preload: true,
});

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600"],
  variable: "--font-be-vn",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Nguyễn Đức Quảng (Quảng UpBase) - Ecom Growth & Digital Marketing",
    template: "%s - Nguyễn Đức Quảng",
  },
  description:
    "Nguyễn Đức Quảng (Đức Quảng, Quảng UpBase) - Digital Marketing Manager tại UpBase. Chia sẻ thực chiến TikTok Shop, Shopee, Meta, khoá học Ecom và công cụ miễn phí cho marketer.",
  keywords: [
    "nguyễn đức quảng", "đức quảng", "quảng upbase", "nguyen duc quang", "kai",
    "ecommerce", "digital marketing", "tiktok shop", "shopee", "performance marketing",
    "khoá học ecom", "foundation ecommerce", "tính phí sàn",
  ],
  authors: [{ name: PERSON_NAME, url: `${SITE_URL}/ve-toi` }],
  creator: PERSON_NAME,
  publisher: PERSON_NAME,
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "Nguyễn Đức Quảng",
    title: "Nguyễn Đức Quảng (Quảng UpBase) - Ecom Growth & Digital Marketing",
    description: "Digital Marketing Manager tại UpBase. Thực chiến TikTok Shop, Shopee, Meta; khoá học và công cụ cho marketer.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Nguyễn Đức Quảng (Quảng UpBase)",
    description: "Marketer · Leader · Mentor.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#08102b",
  width: "device-width",
  initialScale: 1,
};

const organizationLd = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  "@id": `${SITE_URL}/#service`,
  name: "Nguyễn Đức Quảng - Đào tạo & tư vấn Ecommerce",
  url: SITE_URL,
  logo: `${SITE_URL}/icon.png`,
  image: `${SITE_URL}/kai-photo.webp`,
  founder: personRef,
  email: PERSON_EMAIL,
  telephone: PERSON_PHONE,
  address: { "@type": "PostalAddress", addressLocality: "Hà Nội", addressCountry: "VN" },
  areaServed: { "@type": "Country", name: "Vietnam" },
  serviceType: ["Ecommerce Training", "Digital Marketing Training", "Ecommerce Consulting"],
  sameAs: PERSON_SAME_AS,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${jakarta.variable} ${beVietnam.variable}`}>
      <head>
        {/* Preconnect to external services for faster handshake */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://api.web3forms.com" />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />

        {/* Site-wide structured data */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteLd) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationLd) }} />

        {/* Theme init script - chạy TRƯỚC React để set data-theme, tránh FOUC */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
        <ClerkProvider appearance={clerkAppearance}>
          <NextTopLoader
            color="#7da9ff"
            height={2.5}
            showSpinner={false}
            shadow="0 0 12px rgba(20,110,245,0.6),0 0 6px rgba(122,61,255,0.4)"
            easing="cubic-bezier(0.2, 0.8, 0.2, 1)"
            speed={550}
          />
          <NoiseOverlay />
          <CartProvider>
            <SmoothScroll>
              <PageTransition>{children}</PageTransition>
            </SmoothScroll>
            <CartDrawer />
          </CartProvider>
          <LeadPopup />
          <AdminFAB />
          <Analytics />
          <PageviewTracker />
        </ClerkProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
