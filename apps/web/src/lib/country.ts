const COUNTRY_CODES: Record<string, string> = {
  Japan: "JP",
  Australia: "AU",
  Italy: "IT",
  USA: "US",
  "United States": "US",
  Canada: "CA",
  China: "CN",
  Germany: "DE",
  "South Korea": "KR",
  Korea: "KR",
  Malaysia: "MY",
  UK: "GB",
  "United Kingdom": "GB",
  Sweden: "SE",
  Finland: "FI",
  Taiwan: "TW",
  Singapore: "SG",
  Saudi: "SA",
  "Saudi Arabia": "SA",
  Turkey: "TR",
  France: "FR",
  Netherlands: "NL",
  Bangladesh: "BD",
  India: "IN",
  "New Zealand": "NZ",
  Belgium: "BE",
  Spain: "ES",
};

/** Flag emoji for a country name we know; empty otherwise. */
export function flagOf(country: string): string {
  const code = COUNTRY_CODES[country.trim()];
  return code ? String.fromCodePoint(...[...code].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : "";
}
