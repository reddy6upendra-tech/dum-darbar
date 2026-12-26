import type { ReactNode } from 'react';

interface ParchmentCardProps {
  children: ReactNode;
  className?: string;
}

export function ParchmentCard({ children, className = '' }: ParchmentCardProps) {
  return (
    <div className={`parchment-surface brass-frame rounded-2xl text-[#2B1B12] ${className}`}>
      {children}
    </div>
  );
}
