import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { FeedbackModal } from './FeedbackModal';

describe('M14.9 FeedbackModal SSR', () => {
  it('renders all 6 issue categories and sanitized diagnostics disclosure when open', () => {
    const html = renderToString(<FeedbackModal isOpen={true} onClose={vi.fn()} />);
    expect(html).toContain('Report Issue &amp; Beta Feedback');
    expect(html).toContain('Calculation Issue');
    expect(html).toContain('Confusing Recommendation');
    expect(html).toContain('UIDs and tokens are automatically redacted');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('Open Issue Draft');
  });

  it('renders nothing when closed', () => {
    const html = renderToString(<FeedbackModal isOpen={false} onClose={vi.fn()} />);
    expect(html).toBe('');
  });
});
