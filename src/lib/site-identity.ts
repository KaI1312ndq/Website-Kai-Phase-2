// Danh tính dùng chung cho SEO (Person schema, trang /ve-toi, metadata).
// Mọi schema trên site trỏ về cùng một Person qua PERSON_ID để Google gom thành một thực thể.

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.nguyenducquang.website").replace(/\/$/, "");
export const PERSON_ID = `${SITE_URL}/#person`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export const PERSON_NAME = "Nguyễn Đức Quảng";
export const PERSON_ALT_NAMES = ["Đức Quảng", "Quảng UpBase", "Nguyen Duc Quang", "Duc Quang Nguyen", "Kai"];
export const PERSON_TAGLINE = "Digital Marketing Manager tại UpBase, Ecom Growth & Team Builder";
export const PERSON_EMAIL = "qforwork13@gmail.com";
export const PERSON_PHONE = "+84868464658";

// Hồ sơ ngoài site cùng một người (Google dùng để nối Knowledge Graph). Thêm link mới vào đây.
export const PERSON_SAME_AS = [
  "https://www.linkedin.com/in/duc-quang-nguyen-b7495223a/",
  "https://www.facebook.com/quang.uc.571243",
  "https://www.instagram.com/ndq.kai/",
  "https://www.threads.com/@ndq.kai",
  "https://www.wikidata.org/wiki/Q142386275",
];

export const UPBASE = { "@type": "Organization", name: "UpBase Vietnam", url: "https://upbase.vn" };

export const personRef = { "@id": PERSON_ID };

export const personLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  "@id": PERSON_ID,
  name: PERSON_NAME,
  alternateName: PERSON_ALT_NAMES,
  url: `${SITE_URL}/ve-toi`,
  mainEntityOfPage: `${SITE_URL}/ve-toi`,
  image: `${SITE_URL}/kai-photo.webp`,
  description:
    "Nguyễn Đức Quảng (Quảng UpBase) là Digital Marketing Manager tại UpBase Vietnam, quản lý đội performance marketing và hơn 60 dự án thương mại điện tử trên TikTok Shop, Shopee, Meta và Google.",
  jobTitle: "Digital Marketing Manager",
  worksFor: UPBASE,
  nationality: { "@type": "Country", name: "Vietnam" },
  homeLocation: { "@type": "City", name: "Hà Nội" },
  knowsAbout: [
    "Thương mại điện tử", "Ecommerce", "Performance Marketing", "TikTok Shop", "Shopee", "Meta Ads", "Google Ads",
    "Team Building", "Live Commerce", "P&L gian hàng", "Digital Marketing Vietnam",
  ],
  knowsLanguage: ["vi", "en"],
  award: ["TikTok Ad Awards 2024 - Best Commerce Campaign Gold (Super Brand Day, The Bad God)"],
  hasOccupation: {
    "@type": "Occupation",
    name: "Digital Marketing Manager",
    occupationLocation: { "@type": "City", name: "Hà Nội" },
  },
  sameAs: PERSON_SAME_AS,
  email: PERSON_EMAIL,
  address: { "@type": "PostalAddress", addressLocality: "Hà Nội", addressCountry: "VN" },
};

export const websiteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": WEBSITE_ID,
  name: "Nguyễn Đức Quảng",
  alternateName: ["Đức Quảng", "Quảng UpBase"],
  url: SITE_URL,
  inLanguage: "vi-VN",
  publisher: personRef,
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/blog?q={search_term_string}` },
    "query-input": "required name=search_term_string",
  },
};
