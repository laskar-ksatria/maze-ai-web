# Implementation Guide — Code Patterns & Templates

This reference contains the concrete code patterns for each section of the SEO & GEO playbook. Use these as starting templates and adapt to the user's specific stack, brand, and requirements.

> **Note on locale defaults:** Examples below use Swedish (`sv`, `sv_SE`, `SEK`, `/blogg`) as a concrete starting point. Adapt all locale values, currency codes, and URL slugs to match the user's actual site language and market.

## Table of Contents

1. [JSON-LD Schema Module](#1-json-ld-schema-module)
2. [Root Layout Metadata](#2-root-layout-metadata)
3. [Per-Page & Dynamic Metadata](#3-per-page--dynamic-metadata)
4. [Sitemap & Robots Config](#4-sitemap--robots-config)
5. [llms.txt Template](#5-llmstxt-template)
6. [Dynamic OG Image](#6-dynamic-og-image)
7. [Security Headers](#7-security-headers)
8. [Date Utilities](#8-date-utilities)
9. [Blog Post SEO Pattern](#9-blog-post-seo-pattern)
10. [Audit Checklist](#10-audit-checklist)

---

## 1. JSON-LD Schema Module

Create `lib/schema.tsx`. The pattern: typed builder functions that return plain objects, plus a single render component.

```tsx
// lib/schema.tsx
import React from 'react';

// Render component — use this in any page/layout
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

// --- Schema builders ---

interface OrganizationInput {
  name: string;
  url: string;
  logo: string;
  description: string;
  foundingDate?: string;
  address?: { locality: string; region: string; country: string };
  socialProfiles?: string[];
  contactEmail?: string;
  contactPhone?: string;
  knowledgeAreas?: string[];
}

export function organizationSchema(input: OrganizationInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: input.name,
    url: input.url,
    logo: input.logo,
    description: input.description,
    ...(input.foundingDate && { foundingDate: input.foundingDate }),
    ...(input.address && {
      address: {
        '@type': 'PostalAddress',
        addressLocality: input.address.locality,
        addressRegion: input.address.region,
        addressCountry: input.address.country,
      },
    }),
    ...(input.socialProfiles?.length && { sameAs: input.socialProfiles }),
    ...(input.contactEmail && {
      contactPoint: {
        '@type': 'ContactPoint',
        email: input.contactEmail,
        ...(input.contactPhone && { telephone: input.contactPhone }),
        contactType: 'customer service',
      },
    }),
    ...(input.knowledgeAreas?.length && { knowsAbout: input.knowledgeAreas }),
  };
}

interface WebSiteInput {
  name: string;
  url: string;
  language: string;
  publisherName: string;
}

export function webSiteSchema(input: WebSiteInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: input.name,
    url: input.url,
    inLanguage: input.language,
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${input.url}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
    publisher: { '@type': 'Organization', name: input.publisherName },
  };
}

interface SoftwareAppInput {
  name: string;
  url: string;
  description: string;
  category: string;
  platform: string;
  features: string[];
  price?: number;
  currency?: string;
  pricingModel?: string; // 'Monthly', 'Yearly', etc.
}

export function softwareApplicationSchema(input: SoftwareAppInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: input.name,
    url: input.url,
    description: input.description,
    applicationCategory: input.category,
    operatingSystem: input.platform,
    featureList: input.features.join(', '),
    ...(input.price !== undefined && {
      offers: {
        '@type': 'Offer',
        price: input.price,
        priceCurrency: input.currency || 'SEK',
        ...(input.pricingModel && {
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            price: input.price,
            priceCurrency: input.currency || 'SEK',
            unitText: input.pricingModel,
          },
        }),
      },
    }),
  };
}

interface BlogPostInput {
  title: string;
  description: string;
  url: string;
  image?: string;
  datePublished: string;
  dateModified?: string;
  authorName: string;
  publisherName: string;
  publisherLogo: string;
  language: string;
}

export function blogPostingSchema(input: BlogPostInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: input.title,
    description: input.description,
    url: input.url,
    ...(input.image && { image: input.image }),
    datePublished: input.datePublished,
    dateModified: input.dateModified || input.datePublished,
    inLanguage: input.language,
    author: { '@type': 'Person', name: input.authorName },
    publisher: {
      '@type': 'Organization',
      name: input.publisherName,
      logo: { '@type': 'ImageObject', url: input.publisherLogo },
    },
  };
}

export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function webPageSchema(input: { name: string; url: string; description: string; breadcrumbs?: { name: string; url: string }[] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: input.name,
    url: input.url,
    description: input.description,
    ...(input.breadcrumbs && { breadcrumb: breadcrumbSchema(input.breadcrumbs) }),
  };
}

export function faqSchema(questions: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map((q) => ({
      '@type': 'Question',
      name: q.question,
      acceptedAnswer: { '@type': 'Answer', text: q.answer },
    })),
  };
}
```

Usage in a page:

```tsx
// app/page.tsx
import { JsonLd, organizationSchema, webSiteSchema } from '@/lib/schema';

export default function Home() {
  return (
    <>
      <JsonLd data={organizationSchema({ name: 'Brand', url: 'https://example.com', /* ... */ })} />
      <JsonLd data={webSiteSchema({ name: 'Brand', url: 'https://example.com', language: 'sv', publisherName: 'Brand' })} />
      <main>{/* page content */}</main>
    </>
  );
}
```

---

## 2. Root Layout Metadata

```tsx
// app/layout.tsx
import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/next';

const SITE_URL = 'https://example.com';
const BRAND = 'Brand Name';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: BRAND,
    template: `%s | ${BRAND}`,
  },
  description: 'One-line description of the site/product.',
  alternates: {
    canonical: SITE_URL,
    languages: { 'sv-SE': SITE_URL },
  },
  twitter: {
    card: 'summary_large_image',
    // site: '@handle',  // if applicable
  },
  openGraph: {
    locale: 'sv_SE',
    siteName: BRAND,
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sv">
      <body>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
```

---

## 3. Per-Page & Dynamic Metadata

**Static page:**

```tsx
// app/about/page.tsx
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Om oss',
  description: 'Page-specific description.',
  alternates: { canonical: 'https://example.com/om-oss' },
  openGraph: {
    title: 'Om oss',
    description: 'Page-specific description.',
    url: 'https://example.com/om-oss',
  },
};
```

**Dynamic page (blog post):**

```tsx
// app/blogg/[slug]/page.tsx
import type { Metadata } from 'next';
import { getPostBySlug, getAllPosts } from '@/lib/posts';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const post = await getPostBySlug(params.slug);
  if (!post) return {};

  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: `https://example.com/blogg/${post.slug}` },
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.excerpt,
      url: `https://example.com/blogg/${post.slug}`,
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      authors: [post.author],
      images: post.featuredImage ? [{ url: post.featuredImage }] : [],
    },
  };
}

export async function generateStaticParams() {
  const posts = await getAllPosts();
  return posts.map((post) => ({ slug: post.slug }));
}
```

---

## 4. Sitemap & Robots Config

```js
// next-sitemap.config.js
/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl: 'https://example.com',
  generateRobotsTxt: true,
  exclude: ['/admin/*', '/api/*'],
  additionalPaths: async () => [
    { loc: '/', priority: 1.0, changefreq: 'weekly' },
    { loc: '/blogg', priority: 0.8, changefreq: 'daily' },
    { loc: '/priser', priority: 0.8, changefreq: 'monthly' },
  ],
  robotsTxtOptions: {
    policies: [{ userAgent: '*', allow: '/' }],
  },
};
```

Add to `package.json`:

```json
{
  "scripts": {
    "postbuild": "next-sitemap"
  }
}
```

---

## 5. llms.txt Template

```text
# [Brand Name]

> [One-line description]

[Brand Name] is [expanded description — 2-3 sentences explaining what the product does, the core value proposition, and the technology approach. Stick to facts.]

## Who it's for

- [Target audience 1]
- [Target audience 2]
- [Target audience 3]

## Core features

- [Feature 1]: [Brief factual description]
- [Feature 2]: [Brief factual description]
- [Feature 3]: [Brief factual description]

## Pricing

[Pricing summary — tiers, starting price, free trial info]

## Key links

- Website: [URL]
- Blog: [URL]
- Documentation: [URL]
- Book a demo: [URL]
- Contact: [email]

## Contact

- Email: [email]
- Location: [city, country]
```

Keep this under ~50 lines. Update it when features or pricing change. LLMs that encounter this file will use it to answer user questions about your product, so accuracy matters more than persuasion.

---

## 6. Dynamic OG Image

```tsx
// app/opengraph-image.tsx
import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'Brand Name';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
          color: 'white',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ fontSize: 64, fontWeight: 700, marginBottom: 16 }}>
          Brand Name
        </div>
        <div style={{ fontSize: 28, opacity: 0.8 }}>
          One-line description
        </div>
      </div>
    ),
    { ...size }
  );
}
```

---

## 7. Security Headers

```ts
// next.config.ts
import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }];
  },
};

export default nextConfig;
```

---

## 8. Date Utilities

For non-English locales, consistent date formatting matters for both display and SEO:

```ts
// lib/date-utils.ts
const LOCALE = 'sv-SE';

export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat(LOCALE, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(date));
}

export function formatDateShort(date: string | Date): string {
  return new Intl.DateTimeFormat(LOCALE, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(date));
}

export function toISODate(date: string | Date): string {
  return new Date(date).toISOString();
}
```

---

## 9. Blog Post SEO Pattern

Putting it all together for a blog post page:

```tsx
// app/blogg/[slug]/page.tsx
import { JsonLd, blogPostingSchema, breadcrumbSchema } from '@/lib/schema';
import { formatDate } from '@/lib/date-utils';
import { getPostBySlug } from '@/lib/posts';
import { notFound } from 'next/navigation';

// generateMetadata() as shown in section 3 above

export default async function BlogPost({ params }: { params: { slug: string } }) {
  const post = await getPostBySlug(params.slug);
  if (!post) notFound();

  const SITE_URL = 'https://example.com';

  return (
    <>
      <JsonLd
        data={blogPostingSchema({
          title: post.title,
          description: post.excerpt,
          url: `${SITE_URL}/blogg/${post.slug}`,
          image: post.featuredImage,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt,
          authorName: post.author,
          publisherName: 'Brand Name',
          publisherLogo: `${SITE_URL}/images/logo.png`,
          language: 'sv',
        })}
      />
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Hem', url: SITE_URL },
          { name: 'Blogg', url: `${SITE_URL}/blogg` },
          { name: post.title, url: `${SITE_URL}/blogg/${post.slug}` },
        ])}
      />
      <article>
        <header>
          <h1>{post.title}</h1>
          <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
          <p>{post.author}</p>
        </header>
        {post.featuredImage && (
          <img src={post.featuredImage} alt={post.title} />
        )}
        <div dangerouslySetInnerHTML={{ __html: post.content }} />
      </article>
    </>
  );
}
```

---

## 10. Audit Checklist

When auditing an existing project, check for each item and categorize as present / partial / missing:

| Category | Check | Impact |
|---|---|---|
| **GEO** | `/public/llms.txt` exists | High |
| **GEO** | JSON-LD schemas are complete and accurate | High |
| **Meta** | `metadataBase` set in root layout | High |
| **Meta** | Every page has unique title + description | High |
| **Meta** | Canonical URLs on all pages | High |
| **Meta** | OG image (static or dynamic) | Medium |
| **Sitemap** | `sitemap.xml` generated and accessible | High |
| **Sitemap** | `robots.txt` present with sitemap reference | High |
| **Schema** | Organization schema on homepage | High |
| **Schema** | WebSite schema on homepage | Medium |
| **Schema** | BreadcrumbList on inner pages | Medium |
| **Schema** | BlogPosting on blog posts | High (if blog) |
| **Schema** | FAQPage on FAQ sections | Low |
| **HTML** | `<html lang>` attribute set | High |
| **HTML** | Single `<h1>` per page | Medium |
| **HTML** | Semantic landmarks (header, main, footer, nav) | Medium |
| **HTML** | aria-labels on interactive elements | Low |
| **Perf** | Analytics instrumented | Medium |
| **Perf** | Images use `next/image` | Medium |
| **Perf** | Fonts use `display: swap` | Low |
| **Security** | X-Frame-Options header | Low |
| **Security** | X-Content-Type-Options header | Low |
| **Security** | Referrer-Policy header | Low |
| **Security** | Permissions-Policy header | Low |
| **Blog** | Static generation with generateStaticParams | Medium (if blog) |
| **Blog** | Article-type OG with dates | Medium (if blog) |
| **i18n** | OG locale matches site language | Medium |
| **i18n** | JSON-LD inLanguage on all schemas | Medium |

Priority order for fixes: GEO (llms.txt) > Missing metadata > Missing schemas > Sitemap > Semantic HTML > Performance > Security headers.

The rationale: llms.txt is zero-effort, high-upside since almost nobody has it yet. Metadata and schemas are the next biggest bang-for-buck since search engines literally can't index what they can't parse. Everything else is incremental improvement.
