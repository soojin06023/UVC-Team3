import { z } from 'zod';

// WS-02: personalisation text max. 60 characters and an optional image of max. 2 MB, both configurable.
export const limits = () => ({
  maxCustomText: Number(process.env.MAX_CUSTOM_TEXT) || 60,
  maxImageBytes: (Number(process.env.MAX_IMAGE_MB) || 2) * 1024 * 1024,
});

// Stand-in for the external "Content check" system of the UCD/DFD: a simple word filter.
const BLOCKED_WORDS = ['fuck', 'shit', 'bitch', 'nazi', 'kanker', 'kut', 'hoer'];
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export type CheckResult = { approved: true } | { approved: false; reason: string };

export function checkText(text: string | undefined, maxChars = limits().maxCustomText): CheckResult {
  if (!text) return { approved: true };
  if (text.length > maxChars) return { approved: false, reason: `Custom text can be at most ${maxChars} characters` };
  const lower = text.toLowerCase();
  if (BLOCKED_WORDS.some((w) => lower.includes(w))) {
    return { approved: false, reason: 'Custom text did not pass the content check' };
  }
  return { approved: true };
}

/** Checks a data: URL (data:image/png;base64,...) on type and size. */
export function checkImage(dataUrl: string | undefined, maxBytes = limits().maxImageBytes): CheckResult {
  if (!dataUrl) return { approved: true };
  const match = /^data:([\w/+.-]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) return { approved: false, reason: 'Image must be uploaded as a PNG, JPEG, WebP or GIF file' };
  const [, type, base64] = match;
  if (!IMAGE_TYPES.includes(type)) return { approved: false, reason: 'Image must be a PNG, JPEG, WebP or GIF file' };
  const bytes = Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  if (bytes > maxBytes) {
    return { approved: false, reason: `Image can be at most ${Math.round(maxBytes / 1024 / 1024)} MB` };
  }
  return { approved: true };
}

export function checkPersonalisable(personalisable: boolean, customText?: string, imageUrl?: string): CheckResult {
  if (!personalisable && (customText || imageUrl)) {
    return { approved: false, reason: 'This product has a fixed design and cannot be personalised' };
  }
  return { approved: true };
}

export function checkPersonalisation(customText?: string, imageUrl?: string): CheckResult {
  const text = checkText(customText);
  return text.approved ? checkImage(imageUrl) : text;
}

export const basketItemSchema = z.object({
  sku: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(500),
  customText: z.string().trim().max(500).optional().transform((v) => v || undefined),
  imageUrl: z.string().optional().transform((v) => v || undefined),
});

export const basketItemUpdateSchema = z.object({
  quantity: z.number().int().min(1).max(500),
});
