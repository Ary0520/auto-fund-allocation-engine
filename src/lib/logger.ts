import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
});

export default logger;

/**
 * Truncates an EVM address to first 6 + last 4 chars.
 * e.g. "0x1234567890abcdef" → "0x1234...cdef"
 */
export function truncateAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
