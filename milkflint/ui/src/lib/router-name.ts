import type { Board } from '@/lib/api/system';

/** A router that was upgraded still has the name that its first firmware gave it. */
const OLD_NAME = /^milk(?:flint[24]?|beryl(?:ax|7)|brume2)$/i;

/**
 * The router's hostname, or its model while the hostname is the firmware's own
 * name (the one it comes with), which would say the name of the product twice.
 */
export function routerName(board: Board | undefined): string {
  const product = board?.release?.distribution ?? 'LinkWRT';
  const named =
    board !== undefined && board.hostname.toLowerCase() !== product.toLowerCase() && !OLD_NAME.test(board.hostname)
      ? board.hostname
      : undefined;
  return named ?? board?.model ?? 'Router';
}
