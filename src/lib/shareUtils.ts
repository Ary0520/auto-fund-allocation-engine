/**
 * Encode/decode allocation plan data for shareable URLs.
 * Uses base64url encoding — no server storage needed, data lives in the URL.
 */

import type { AllocationPlan } from '@/types';

export interface ShareableData {
  plan: AllocationPlan;
  sharedAt: string;
}

export function encodePlan(plan: AllocationPlan): string {
  const data: ShareableData = { plan, sharedAt: new Date().toISOString() };
  const json = JSON.stringify(data);
  // btoa works in browser; Buffer.from works in Node (Next.js API routes)
  if (typeof window !== 'undefined') {
    return btoa(encodeURIComponent(json))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  }
  return Buffer.from(json).toString('base64url');
}

export function decodePlan(encoded: string): ShareableData | null {
  try {
    // Restore base64url padding
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padding = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));

    let json: string;
    if (typeof window !== 'undefined') {
      json = decodeURIComponent(atob(padded + padding));
    } else {
      json = Buffer.from(padded + padding, 'base64').toString('utf-8');
    }
    return JSON.parse(json) as ShareableData;
  } catch {
    return null;
  }
}
