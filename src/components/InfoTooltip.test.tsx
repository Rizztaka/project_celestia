import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InfoTooltip } from './InfoTooltip';

describe('M10.8 InfoTooltip Accessibility', () => {
  it('renders accessible button trigger with 44px mobile touch target and aria-expanded semantics', () => {
    const html = renderToStaticMarkup(
      React.createElement(InfoTooltip, {
        title: 'Calculation Notes',
        content: 'Deterministic explanation',
      })
    );
    expect(html).toContain('aria-label="Calculation Notes"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('min-w-[44px]');
    expect(html).toContain('min-h-[44px]');
  });
});
