import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { optimizeTeamArtifacts } from '../engines/joint-artifact-optimizer';
import { computeApplyAllocationDiff } from '../services/team-optimizer-client';
import { TeamOptimizerView } from './TeamOptimizerView';
import { TeamOptimizerResultsPanel } from './optimizer/TeamOptimizerResultsPanel';
import { TeamOptimizerApplyModal } from './optimizer/TeamOptimizerApplyModal';

describe('M13.9 TeamOptimizerView SSR & Component Verification', () => {
  it('renders TeamOptimizerView setup cleanly without runtime errors', () => {
    const html = renderToString(<TeamOptimizerView evaluatedAt="2026-12-06" />);
    expect(html).toContain('4-Character Team Configuration');
    expect(html).toContain('Balanced (Recommended)');
    expect(html).toContain('Optimize 4-Character Team');
  });

  it('renders TeamOptimizerResultsPanel and TeamOptimizerApplyModal with real optimizer output', async () => {
    const optRes = await optimizeTeamArtifacts({
      team: [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'RaidenShogun' },
      ],
      rawArtifacts: [],
      executionContext: { evaluatedAt: '2026-12-06' },
    });

    const resultsHtml = renderToString(
      <TeamOptimizerResultsPanel
        baselineResponse={null}
        optimizationResponse={optRes}
        selectedSolutionId={optRes.recommended.id}
        onSelectSolutionId={() => {}}
        onOpenApplyModal={() => {}}
        canRollback={false}
        onRollbackLastApply={() => {}}
      />,
    );
    expect(resultsHtml).toContain('Practical Team DPS');
    expect(resultsHtml).toContain('Rotation ER Sufficiency');
    expect(resultsHtml).toContain('Resin ROI');
    expect(resultsHtml).toContain('Team-Adjusted Stat Targets');
    expect(resultsHtml).toContain('Matches Currently Equipped Gear');

    const proposedSolution = {
      ...optRes.recommended,
      totalSwaps: 2,
    };
    const proposedHtml = renderToString(
      <TeamOptimizerResultsPanel
        baselineResponse={null}
        optimizationResponse={{
          ...optRes,
          recommended: proposedSolution,
        }}
        selectedSolutionId={proposedSolution.id}
        onSelectSolutionId={() => {}}
        onOpenApplyModal={() => {}}
        canRollback={false}
        onRollbackLastApply={() => {}}
      />,
    );
    expect(proposedHtml).toContain('Simulated Proposal — Not Yet Applied to Inventory');

    const appliedHtml = renderToString(
      <TeamOptimizerResultsPanel
        baselineResponse={null}
        optimizationResponse={optRes}
        selectedSolutionId={optRes.recommended.id}
        appliedSolutionId={optRes.recommended.id}
        onSelectSolutionId={() => {}}
        onOpenApplyModal={() => {}}
        canRollback={true}
        onRollbackLastApply={() => {}}
      />,
    );
    expect(appliedHtml).toContain('Applied to Saved Inventory');
    expect(appliedHtml).toContain('Rollback Last Apply');

    const diffs = computeApplyAllocationDiff([], optRes.recommended.allocations);
    const modalHtml = renderToString(
      <TeamOptimizerApplyModal
        isOpen={true}
        solution={optRes.recommended}
        diffs={diffs}
        onConfirm={() => {}}
        onClose={() => {}}
      />,
    );
    expect(modalHtml).toContain('Confirm Artifact Reassignment');
  });
});
