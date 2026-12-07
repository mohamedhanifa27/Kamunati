/**
 * Telegram Bot Security & Access Control Helper
 */

export interface AuthorizationConfig {
  allowedUserIds: Set<number>;
  allowedChannelId: number | null;
}

/**
 * Parses a comma-separated list of numeric Telegram user IDs.
 * Filters out invalid or non-positive values.
 */
export function parseAllowedUserIds(raw?: string): Set<number> {
  if (!raw || typeof raw !== 'string') return new Set();
  const ids = raw
    .split(',')
    .map(id => id.trim())
    .filter(id => /^\d+$/.test(id))
    .map(Number)
    .filter(id => Number.isSafeInteger(id) && id > 0);
  return new Set(ids);
}

/**
 * Checks whether an incoming Telegram update is from an authorized sender or channel.
 */
export function isSenderAuthorized(
  config: AuthorizationConfig,
  senderId?: number,
  chatId?: number | string,
  isChannelPost = false
): boolean {
  if (isChannelPost) {
    return config.allowedChannelId !== null && Number(chatId) === config.allowedChannelId;
  }
  if (!senderId) return false;
  return config.allowedUserIds.has(senderId);
}

/**
 * Checks if the chat type is a public/private group.
 */
export function isGroupChat(chatType?: string): boolean {
  return chatType === 'group' || chatType === 'supergroup';
}
