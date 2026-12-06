import React from 'react';
import { useCampus } from './CampusProvider';

export default function CampusBrand({ compact = false }: { compact?: boolean }) {
  const { metadata } = useCampus();
  return (
    <div className="min-w-0 border-l-4 pl-3"
      style={{ borderColor: metadata?.primaryColor ?? '#EA580C' }}>
      <div className={`font-bold text-gray-900 ${compact ? 'text-lg' : 'text-xl'}`}>
        <span className="break-words">{metadata?.platformName ?? 'CampusConnect'}</span>
      </div>
      {metadata && (
        <p className="text-xs text-gray-600" title={metadata.universityName}>
          {compact ? metadata.campusLabel : metadata.universityName}
        </p>
      )}
    </div>
  );
}
