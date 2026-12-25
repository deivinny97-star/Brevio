import { useEffect } from 'react';

export const DEFAULT_OG_IMAGE_PATH = '/images/og-brevio.jpg';

export interface PageMetaProps {
  title: string;
  description: string;
  noindex?: boolean;
  canonicalPath?: string;
  ogImagePath?: string;
  structuredData?: Record<string, unknown>;
}

function setMetaTag(selector: string, attributes: Record<string, string>, content: string) {
  let element = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!element) {
    element = document.createElement('meta');
    Object.entries(attributes).forEach(([key, value]) => element?.setAttribute(key, value));
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function setCanonicalLink(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function PageMeta({
  title,
  description,
  noindex = false,
  canonicalPath,
  ogImagePath = DEFAULT_OG_IMAGE_PATH,
  structuredData,
}: PageMetaProps) {
  useEffect(() => {
    document.title = title;

    const configuredOrigin = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
    const origin = configuredOrigin && /^https?:\/\//i.test(configuredOrigin)
      ? configuredOrigin.replace(/\/+$/, '')
      : window.location.origin;

    const path = canonicalPath ?? window.location.pathname;
    const absoluteUrl = `${origin}${path.startsWith('/') ? path : `/${path}`}`;
    const absoluteImage = ogImagePath.startsWith('http')
      ? ogImagePath
      : `${origin}${ogImagePath.startsWith('/') ? ogImagePath : `/${ogImagePath}`}`;

    setMetaTag('meta[name="description"]', { name: 'description' }, description);
    setMetaTag(
      'meta[name="robots"]',
      { name: 'robots' },
      noindex ? 'noindex, nofollow' : 'index, follow'
    );
    setMetaTag('meta[property="og:title"]', { property: 'og:title' }, title);
    setMetaTag('meta[property="og:description"]', { property: 'og:description' }, description);
    setMetaTag('meta[property="og:url"]', { property: 'og:url' }, absoluteUrl);
    setMetaTag('meta[property="og:image"]', { property: 'og:image' }, absoluteImage);
    setMetaTag('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
    setMetaTag('meta[name="twitter:description"]', { name: 'twitter:description' }, description);
    setMetaTag('meta[name="twitter:image"]', { name: 'twitter:image' }, absoluteImage);
    setCanonicalLink(absoluteUrl);

    const scriptId = 'brevio-route-jsonld';
    const existingScript = document.getElementById(scriptId);
    if (existingScript) {
      existingScript.remove();
    }

    if (structuredData) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(structuredData);
      document.head.appendChild(script);
    }

    return () => {
      const routeScript = document.getElementById(scriptId);
      if (routeScript) routeScript.remove();
    };
  }, [title, description, noindex, canonicalPath, ogImagePath, structuredData]);

  return null;
}
