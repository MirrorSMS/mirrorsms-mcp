import { getPreferenceValues } from "@raycast/api";
import { authHeaders, buildUrl, MirrorSMSClient, normalizeBaseUrl } from "./client";

export function getConfig() {
  const { apiKey, baseUrl } = getPreferenceValues<Preferences>();
  return { apiKey, baseUrl };
}

export function getClient() {
  return new MirrorSMSClient(getConfig());
}

export function apiUrl(path: string, query: Record<string, string | number | undefined> = {}) {
  return buildUrl(getConfig().baseUrl, path, query);
}

export function apiHeaders() {
  return authHeaders(getConfig().apiKey);
}

export function consoleUrl() {
  return `${normalizeBaseUrl(getConfig().baseUrl)}/app#/api`;
}
