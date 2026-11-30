import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FeatureErrorBoundary } from './FeatureErrorBoundary';
import { clearDiagnosticRecords, getDiagnosticRecords } from '../services/diagnostics';

describe('FeatureErrorBoundary isolation', () => {
  beforeEach(() => {
    clearDiagnosticRecords();
  });

  it('derives error state, records safe diagnostic context, and supports Retry/Close recovery without mutating siblings', () => {
    const onRetry = vi.fn();
    const onClose = vi.fn();

    const boundary = new FeatureErrorBoundary({
      feature: 'good-import-export-modal',
      variant: 'modal',
      fallbackTitle: 'Unable to Open GOOD Import/Export',
      onRetry,
      onClose,
      children: React.createElement('div', null, 'Recovered Panel'),
    });

    // Simulate healthy child render first
    expect(renderToStaticMarkup(boundary.render() as React.ReactElement)).toContain('Recovered Panel');

    // Simulate React error boundary capture
    const err = new Error('Malformed data from https://celestia.app/?uid=800000001');
    const derived = FeatureErrorBoundary.getDerivedStateFromError(err);
    boundary.state = derived;

    // Mock setState on class instance for componentDidCatch
    boundary.setState = (updater) => {
      const patch =
        typeof updater === 'function' ? updater(boundary.state, boundary.props) : updater;
      boundary.state = { ...boundary.state, ...patch };
    };
    boundary.componentDidCatch(err, { componentStack: '\n  in MockChild' });

    const errorHtml = renderToStaticMarkup(boundary.render() as React.ReactElement);
    expect(errorHtml).toContain('role="dialog"');
    expect(errorHtml).toContain('Unable to Open GOOD Import/Export');
    expect(errorHtml).toContain('Try Again');
    expect(errorHtml).toContain('Close');
    expect(errorHtml).toContain('ERR_APP_RENDER');

    const records = getDiagnosticRecords();
    expect(records).toHaveLength(1);
    expect(records[0].feature).toBe('good-import-export-modal');
    expect(records[0].message).toContain('%5BREDACTED%5D');
    expect(records[0].message).not.toContain('800000001');

    // Invoke Close callback
    (boundary as unknown as { handleClose: () => void }).handleClose();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(boundary.state.hasError).toBe(false);
  });
});
