import { describe, it, expect } from 'vitest';
import { selectDefaultBannerSelection } from './reliability-presentation';

describe('M10.7 Default Banner Selection Reason Metadata', () => {
  it('distinguishes active, upcoming, and expired_archive_fallback selection reasons cleanly', () => {
    const active = selectDefaultBannerSelection(new Date('2026-11-28T12:00:00Z'));
    expect(['active', 'upcoming']).toContain(active.reason);
    expect(active.bannerId).toBeTruthy();

    const postExpiry = selectDefaultBannerSelection(new Date('2027-06-01T12:00:00Z'));
    expect(postExpiry.reason).toBe('expired_archive_fallback');
    expect(postExpiry.bannerId).toBeTruthy();
  });
});
