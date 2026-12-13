import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { AccountBackupModal } from './AccountBackupModal';

describe('M14.8 Privacy & Data Controls Disclosure', () => {
  it('renders Data & Privacy tab disclosing local-only storage, Enka/AllOrigins requests, and import merge rules', () => {
    const html = renderToString(
      <AccountBackupModal isOpen={true} onClose={vi.fn()} initialTab="privacy" />,
    );
    expect(html).toContain('Data &amp; Privacy');
    expect(html).toContain('localStorage');
    expect(html).toContain('enka.network');
    expect(html).toContain('allorigins');
    expect(html).toContain('Demo Mode');
    expect(html).toContain('preserves custom builds');
  });
});
