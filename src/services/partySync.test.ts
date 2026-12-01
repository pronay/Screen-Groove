import { describe, expect, it } from 'vitest';
import {
  computePeerOrdering,
  generateRoomCode,
  normalizeRoomCode,
} from './partySync';

describe('partySync helpers', () => {
  it('generates and normalizes uppercase party room codes', () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
    expect(normalizeRoomCode('  abc-123! ')).toBe('ABC-123');
  });

  it('computes deterministic fixture chase slots across peers', () => {
    const first = computePeerOrdering('peer-b', ['peer-c', 'peer-a']);
    const second = computePeerOrdering('peer-a', ['peer-b', 'peer-c']);
    const third = computePeerOrdering('peer-c', ['peer-a', 'peer-b']);

    expect(first).toEqual({ slot: 1, total: 3 });
    expect(second).toEqual({ slot: 0, total: 3 });
    expect(third).toEqual({ slot: 2, total: 3 });
  });
});
