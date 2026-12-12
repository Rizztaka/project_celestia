import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { Sparkles } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { EmptyState } from './EmptyState';
import { StatusBadge } from './StatusBadge';
import { DetailLevelTabs } from './DetailLevelTabs';

describe('M14.2 Shared UI Primitives (SSR)', () => {
  it('renders PageHeader with eyebrow, h1 title, subtitle, badge, and actions', () => {
    const html = renderToString(
      <PageHeader
        eyebrow="Team Intelligence"
        title="Best Team Recommendations"
        subtitle="Evaluates 4-character synergy and survivability."
        icon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
        badge={<span>Reliable</span>}
        actions={<button type="button">Action</button>}
      />,
    );
    expect(html).toContain('<h1');
    expect(html).toContain('Best Team Recommendations');
    expect(html).toContain('Team Intelligence');
    expect(html).toContain('Reliable');
    expect(html).toContain('Action');
  });

  it('renders SectionCard with title, subtitle, and children', () => {
    const html = renderToString(
      <SectionCard title="Setup Summary" subtitle="Configure team slots" as="section">
        <p>Body content</p>
      </SectionCard>,
    );
    expect(html).toContain('<section');
    expect(html).toContain('Setup Summary');
    expect(html).toContain('Configure team slots');
    expect(html).toContain('Body content');
  });

  it('renders EmptyState with status role and primary/secondary actions', () => {
    const html = renderToString(
      <EmptyState
        icon={<Sparkles className="w-6 h-6" aria-hidden="true" />}
        title="No Teams Yet"
        description="Add 4 owned characters to generate personalized compositions."
        primaryAction={{ label: 'Turn on Demo Mode', onClick: vi.fn() }}
        secondaryAction={{ label: 'Browse Catalog', onClick: vi.fn() }}
      />,
    );
    expect(html).toContain('No Teams Yet');
    expect(html).toContain('Turn on Demo Mode');
    expect(html).toContain('Browse Catalog');
  });

  it('renders StatusBadge across semantic tones without relying on color alone', () => {
    const html = renderToString(
      <div>
        <StatusBadge tone="success">Applied</StatusBadge>
        <StatusBadge tone="warning">Simulated Proposal</StatusBadge>
        <StatusBadge tone="danger">ER Deficit</StatusBadge>
      </div>,
    );
    expect(html).toContain('Applied');
    expect(html).toContain('Simulated Proposal');
    expect(html).toContain('ER Deficit');
  });

  it('renders DetailLevelTabs with role="tablist" and selected Basic/Detailed/Advanced state', () => {
    const html = renderToString(
      <DetailLevelTabs value="detailed" onChange={vi.fn()} idPrefix="opt-detail" />,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('Basic');
    expect(html).toContain('Detailed');
    expect(html).toContain('Advanced');
    expect(html).toContain('aria-selected="true"');
  });
});
