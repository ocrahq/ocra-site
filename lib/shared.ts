import { i18n, type Locale } from "./i18n";

export const gitConfig = {
  user: "ocrahq",
  repo: "Open-CR-Agent",
  branch: "main",
};

export const repoUrl = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;

// English lives at the root and other languages under their prefix.
export function localePath(locale: Locale, path: string): string {
  return locale === i18n.defaultLanguage ? path : `/${locale}${path === "/" ? "" : path}`;
}

// ocra Cloud's console; the landing page's sign-in and "start" links.
export const cloudUrl = "https://app.ocracloud.com";

// Public replays in Ocra Cloud. Start Hono one confirmation short so
// the visitor can move a task up and undo that change.
export const demoUrl = `${cloudUrl}/demo`;
export const evidenceDemoUrl = `${demoUrl}?view=evidence&repo=hono&votes=1`;
