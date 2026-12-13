import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { HelpGuideModal } from './HelpGuideModal';

describe('M14.6 HelpGuideModal SSR', () => {
  it('renders feature guides and canonical terminology glossary when open', () => {
    const html = renderToString(<HelpGuideModal isOpen={true} onClose={vi.fn()} />);
    expect(html).toContain('Celestia Guide &amp; Glossary');
    expect(html).toContain('ER Requirement');
    expect(html).toContain('Resin ROI');
    expect(html).toContain('Team-Aware Artifact Optimizer');
  });

  it('renders nothing when closed', () => {
    const html = renderToString(<HelpGuideModal isOpen={false} onClose={vi.fn()} />);
    expect(html).toBe('');
  });
});
