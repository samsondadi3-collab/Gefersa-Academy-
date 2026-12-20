import { LOGO_ASSET_PATH } from '../types/school';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  fit?: 'cover' | 'contain';
  className?: string;
}

export function BrandLogo({ size = 'md', fit = 'contain', className = '' }: BrandLogoProps) {
  const dimensions =
    size === 'lg'
      ? 'h-28 w-[228px] rounded-2xl px-2.5 py-1.5'
      : size === 'sm'
      ? 'h-14 w-[118px] rounded-xl px-1.5 py-1'
      : 'h-20 w-[168px] rounded-xl px-2 py-1.5';

  return (
    <div
      className={`relative overflow-hidden bg-white border border-slate-200/90 shadow-sm shrink-0 flex items-center justify-center ${dimensions} ${className}`}
    >
      <img
        src={LOGO_ASSET_PATH}
        alt="Gefersa Academy Logo"
        className={
          fit === 'cover'
            ? 'w-full h-full object-cover object-center'
            : 'w-full h-full object-contain object-center'
        }
      />
    </div>
  );
}
