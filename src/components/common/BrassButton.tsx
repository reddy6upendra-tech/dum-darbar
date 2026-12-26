import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { audioEngine } from '../../audio/AudioEngine';

type Variant = 'saffron' | 'teal' | 'emerald' | 'terracotta' | 'wood' | 'ghost';

interface BrassButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const STYLES: Record<Variant, string> = {
  saffron:
    'bg-gradient-to-b from-[#F6BC46] to-[#D98218] text-[#2B1B12] border-[#8E5610] shadow-[0_4px_0_#7A4608,inset_0_1px_0_rgba(255,250,220,0.7)] hover:brightness-105',
  teal:
    'bg-gradient-to-b from-[#2A8A87] to-[#175755] text-[#FBF3E4] border-[#0E3B3A] shadow-[0_4px_0_#0D3534,inset_0_1px_0_rgba(255,255,255,0.28)] hover:brightness-105',
  emerald:
    'bg-gradient-to-b from-[#2E7559] to-[#1B4A38] text-[#FBF3E4] border-[#113125] shadow-[0_4px_0_#102C21,inset_0_1px_0_rgba(255,255,255,0.25)] hover:brightness-105',
  terracotta:
    'bg-gradient-to-b from-[#DC6D48] to-[#B04927] text-[#FBF3E4] border-[#782E17] shadow-[0_4px_0_#6B2813,inset_0_1px_0_rgba(255,235,215,0.35)] hover:brightness-105',
  wood:
    'bg-gradient-to-b from-[#663E28] to-[#3E2416] text-[#FBF3E4] border-[#C59643] shadow-[0_3px_0_#24140B,inset_0_1px_0_rgba(255,228,176,0.22)] hover:brightness-110',
  ghost:
    'bg-[#2B1B12]/10 text-[#2B1B12] border-[#C59643]/50 hover:bg-[#2B1B12]/16 shadow-none',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-xl border',
  md: 'px-4 py-2.5 text-sm rounded-xl border-2',
  lg: 'px-6 py-3.5 text-base rounded-2xl border-2',
};

export function BrassButton({
  variant = 'saffron',
  size = 'md',
  className = '',
  onClick,
  disabled,
  children,
  ...rest
}: BrassButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled}
      onClick={(e) => {
        if (!disabled) audioEngine.playTap();
        onClick?.(e);
      }}
      className={`inline-flex items-center justify-center gap-2 font-bold tracking-tight transition-all duration-100 active:translate-y-[2px] active:shadow-none disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0 ${STYLES[variant]} ${SIZES[size]} ${className}`}
    >
      {children}
    </button>
  );
}
