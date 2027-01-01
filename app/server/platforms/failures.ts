import { cookiesArgs } from "../cookies.js";
import { errorMessage } from "../utils.js";
import type { UserFacingError } from "./Platform.js";

interface Failure {
  key: string;
  pattern: RegExp;
  /** Could work on the next try; everything else stays as it is, however often it is tried. */
  isPassing?: true;
  /** Goes away with a login, so stored cookies must have been refused. */
  needsLogin?: true;
}

/**
 * What yt-dlp says about failures a user can make sense of. The first match counts, so the more specific
 * ones come first. Mirrored in Failures.kt.
 */
const FAILURES: Failure[] = [
  { key: "errors.storageFull", pattern: /no space left on device|ENOSPC|not enough space|disk full/i },
  // Trying again at once would only prolong it.
  { key: "errors.rateLimited", pattern: /rate.?limit|try again later|too many requests|HTTP Error 429/i },
  { key: "errors.signInRequired", pattern: /sign in to confirm you.{1,2}re not a bot/i, needsLogin: true },
  { key: "errors.ageRestricted", pattern: /confirm your age|age.?restricted|inappropriate for some users/i, needsLogin: true },
  { key: "errors.regionLocked", pattern: /(?:not|n't)[^.]{0,40}available (?:in|from) your (?:country|location|region)|geo.?restrict|blocked it in your country/i },
  { key: "errors.notStartedYet", pattern: /live event will begin|premieres? (?:in|will begin)|live stream (?:will|has not)|has not started/i },
  { key: "errors.membersOnly", pattern: /members.only|join this channel|only available (?:for|to) (?:subscribers|members)|subscriber.only/i, needsLogin: true },
  { key: "errors.privateVideo", pattern: /private video|(?:video|post|account|user'?s? account) is private|this (?:video|post) is protected/i, needsLogin: true },
  { key: "errors.loginRequired", pattern: /login required|log ?in (?:to|is) |requires? (?:authentication|login)|only available for registered users|use --cookies/i, needsLogin: true },
  { key: "errors.noFileProduced", pattern: /nothing was recorded/i },
  { key: "errors.siteNotSupported", pattern: /unsupported url|no suitable extractor/i },
  { key: "errors.drmProtected", pattern: /DRM.protected/i },
  { key: "errors.videoGone", pattern: /video unavailable|has been removed|no longer available|been (?:deleted|terminated)|does(?:n't| not) exist|(?:video|post|content) (?:is (?:un|not )|isn't )available|HTTP Error (?:404|410)/i },
  { key: "errors.noConnection", pattern: /getaddrinfo|name resolution|no address associated|unable to resolve|network is unreachable|failed to establish a new connection/i, isPassing: true },
];

function findFailure(message: string): Failure | undefined {
  return FAILURES.find(({ pattern }) => pattern.test(message));
}

export function isPermanentFailure(err: unknown): boolean {
  const failure = findFailure(errorMessage(err));
  return failure !== undefined && !failure.isPassing;
}

/** The message for a known failure, with yt-dlp's own words as `raw`; null for an unknown one. */
export function describeFailure(err: unknown, fallbackRaw?: string): UserFacingError | null {
  const raw = errorMessage(err, fallbackRaw);
  const failure = findFailure(raw);
  if (!failure) return null;
  const isRefused = failure.needsLogin && cookiesArgs().length > 0;
  return { key: isRefused ? "errors.cookiesRefused" : failure.key, params: { raw } };
}
