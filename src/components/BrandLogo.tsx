import { LOGO_ASSET_PATH } from '../types/school';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  const dimensions =
    size === 'lg'
      ? 'w-24 h-24 rounded-2xl'
      : size === 'sm'
      ? 'w-9 h-9 rounded-lg'
      : 'w-11 h-11 rounded-xl';

  return (
    <div
      className={`relative overflow-hidden bg-white border border-slate-200/80 shadow-xs shrink-0 flex items-center justify-center ${dimensions} ${className}`}
    >
      <img
        src={LOGO_ASSET_PATH}
        alt="Gefersa Academy Logo"
        className="w-full h-full object-cover object-center scale-[1.16]"
      />
    </div>
  );
}
