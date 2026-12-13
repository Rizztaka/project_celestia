import React from 'react';
import { GLOSSARY_TERMS, type GlossaryTermKey } from '../data/glossary-terms';
import { InfoTooltip } from './InfoTooltip';

export interface TermTooltipProps {
  termKey: GlossaryTermKey;
  align?: 'center' | 'left' | 'right';
}

export const TermTooltip: React.FC<TermTooltipProps> = ({ termKey, align = 'center' }) => {
  const entry = GLOSSARY_TERMS[termKey];
  return (
    <InfoTooltip
      title={entry.term}
      align={align}
      content={
        <div className="space-y-1">
          <p className="font-medium text-zinc-100">{entry.shortDefinition}</p>
          <p className="text-[11px] text-zinc-300">{entry.details}</p>
        </div>
      }
    />
  );
};
