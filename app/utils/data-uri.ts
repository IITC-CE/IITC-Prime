// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Plugin icon data URIs: an SVG is rendered from its markup, a raster is decoded from its base64
// data, and anything else falls back to a placeholder.

const DATA_URI_RE = /^data:([^,]*?),(.*)$/s;
const BASE64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export interface ParsedDataUri {
  mimeType: string;
  isBase64: boolean;
  data: string;
}

export const parseDataUri = (uri: string): ParsedDataUri | null => {
  const match = typeof uri === 'string' && uri.match(DATA_URI_RE);
  if (!match) return null;
  const params = match[1].split(';').map(p => p.trim().toLowerCase());
  return {
    mimeType: params[0],
    isBase64: params.includes('base64'),
    data: match[2],
  };
};

// Whitespace-free base64, or null
const cleanBase64 = (data: string): string | null => {
  const b64 = data.replace(/\s+/g, '');
  return b64 && BASE64_RE.test(b64) ? b64 : null;
};

const decodeBase64Utf8 = (b64: string): string => {
  // atob yields bytes as Latin-1 characters; percent-encode them to decode as UTF-8
  const bytes = atob(b64);
  let percent = '';
  for (let i = 0; i < bytes.length; i++) {
    percent += '%' + bytes.charCodeAt(i).toString(16).padStart(2, '0');
  }
  return decodeURIComponent(percent);
};

// Base64 or percent-encoded SVG; null for anything else
export const svgFromDataUri = (uri: string): string | null => {
  const parsed = parseDataUri(uri);
  if (!parsed) return null;
  let svg: string;
  try {
    if (parsed.isBase64) {
      const b64 = cleanBase64(parsed.data);
      if (!b64) return null;
      svg = decodeBase64Utf8(b64);
    } else {
      svg = decodeURIComponent(parsed.data);
    }
  } catch {
    return null;
  }
  return /<svg[\s>]/i.test(svg) ? svg : null;
};

// Whitespace-free base64 data of a base64 data URI, or null
export const rasterBase64 = (uri: string): string | null => {
  const parsed = parseDataUri(uri);
  return (parsed?.isBase64 && cleanBase64(parsed.data)) || null;
};
