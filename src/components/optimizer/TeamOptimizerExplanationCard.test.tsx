import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { optimizeTeamArtifacts } from '../../engines/joint-artifact-optimizer';
import {
  TeamOptimizerExplanationCard,
  buildOptimizerPlainExplanation,
} from './TeamOptimizerExplanationCard';

describe('M14.6 TeamOptimizerExplanationCard & Plain-English Transparency', () => {
  it('explains objective choice, ER sufficiency, buff interactions, and limitations from real optimizer output', async () => {
    const res = await optimizeTeamArtifacts({
      team: [
        { characterId: 'Xiangling' },
        { characterId: 'Xingqiu' },
        { characterId: 'Bennett' },
        { characterId: 'RaidenShogun' },
      ],
      rawArtifacts: [],
      executionContext: { evaluatedAt: '2026-12-06' },
    });

    const explanation = buildOptimizerPlainExplanation(
      res.recommended.evaluation,
      res.baseline,
      res.recommended,
      res.resinRoi,
    );

    expect(explanation.headline.length).toBeGreaterThan(10);
    expect(explanation.energySummary).toMatch(/ER|Energy/i);
    expect(explanation.reasons.length).toBeGreaterThan(0);

    const html = renderToString(
      <TeamOptimizerExplanationCard
        evaluation={res.recommended.evaluation}
        baseline={res.baseline}
        activeSolution={res.recommended}
        resinRoi={res.resinRoi}
      />,
    );
    expect(html).toContain('Why This Recommendation');
    expect(html).toContain(explanation.energySummary);
  });
});
