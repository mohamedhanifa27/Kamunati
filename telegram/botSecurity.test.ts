import { describe, it, expect } from 'vitest';
import { parseAllowedUserIds, isSenderAuthorized, isGroupChat } from './botSecurity';

describe('Telegram Bot Security & Authorization', () => {
  describe('parseAllowedUserIds', () => {
    it('should parse comma-separated numeric user IDs', () => {
      const ids = parseAllowedUserIds('12345678, 87654321, 99999');
      expect(ids.size).toBe(3);
      expect(ids.has(12345678)).toBe(true);
      expect(ids.has(87654321)).toBe(true);
      expect(ids.has(99999)).toBe(true);
    });

    it('should handle empty or undefined strings gracefully', () => {
      expect(parseAllowedUserIds('').size).toBe(0);
      expect(parseAllowedUserIds(undefined).size).toBe(0);
      expect(parseAllowedUserIds('   ').size).toBe(0);
    });

    it('should filter out invalid strings or non-numeric tokens', () => {
      const ids = parseAllowedUserIds('12345, abc, -50, 0, 67890');
      expect(ids.size).toBe(2);
      expect(ids.has(12345)).toBe(true);
      expect(ids.has(67890)).toBe(true);
    });

    it('should reject Infinity and decimal values', () => {
      const ids = parseAllowedUserIds('12345, Infinity, 123.45, NaN');
      expect(ids.size).toBe(1);
      expect(ids.has(12345)).toBe(true);
    });
  });

  describe('isSenderAuthorized', () => {
    const config = {
      allowedUserIds: new Set([111, 222]),
      allowedChannelId: -1009876543210
    };

    it('should authorize senders present in allowedUserIds', () => {
      expect(isSenderAuthorized(config, 111, 111, false)).toBe(true);
      expect(isSenderAuthorized(config, 222, 222, false)).toBe(true);
    });

    it('should reject senders not in allowedUserIds', () => {
      expect(isSenderAuthorized(config, 999, 999, false)).toBe(false);
      expect(isSenderAuthorized(config, undefined, 999, false)).toBe(false);
    });

    it('should authorize channel posts only if chat ID matches allowedChannelId', () => {
      expect(isSenderAuthorized(config, undefined, -1009876543210, true)).toBe(true);
      expect(isSenderAuthorized(config, undefined, -1001111111111, true)).toBe(false);
    });

    it('should reject channel posts if allowedChannelId is null', () => {
      const noChannelConfig = { allowedUserIds: new Set([111]), allowedChannelId: null };
      expect(isSenderAuthorized(noChannelConfig, undefined, -1009876543210, true)).toBe(false);
    });

    it('should reject all senders if allowedUserIds is empty', () => {
      const emptyConfig = { allowedUserIds: new Set<number>(), allowedChannelId: null };
      expect(isSenderAuthorized(emptyConfig, 111, 111, false)).toBe(false);
    });
  });

  describe('isGroupChat', () => {
    it('should return true for group and supergroup types', () => {
      expect(isGroupChat('group')).toBe(true);
      expect(isGroupChat('supergroup')).toBe(true);
    });

    it('should return false for private chats and channels', () => {
      expect(isGroupChat('private')).toBe(false);
      expect(isGroupChat('channel')).toBe(false);
      expect(isGroupChat(undefined)).toBe(false);
    });
  });
});
