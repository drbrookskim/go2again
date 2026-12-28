// 공통 버튼. 터치 영역 44px 이상, 키보드 포커스 표시를 기본으로 갖는다.
import Link from 'next/link';

type Variant = 'primary' | 'secondary' | 'ghost' | 'accent';

const BASE =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-5 text-base font-semibold transition ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ' +
  'disabled:cursor-not-allowed disabled:opacity-50';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand text-brand-ink hover:bg-brand-strong active:bg-brand-strong',
  secondary: 'border border-line bg-surface-2/60 text-ink hover:bg-surface-2 active:bg-surface-2',
  ghost: 'text-ink underline decoration-brand/60 underline-offset-4 hover:decoration-brand',
  accent: 'bg-accent text-accent-ink hover:bg-accent-strong active:bg-accent-strong',
};

export function buttonClass(variant: Variant = 'primary', extra = ''): string {
  return `${BASE} ${VARIANTS[variant]} ${extra}`.trim();
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant };

export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...rest} />;
}

type LinkButtonProps = React.ComponentProps<typeof Link> & { variant?: Variant };

export function LinkButton({ variant = 'secondary', className = '', ...rest }: LinkButtonProps) {
  return <Link className={buttonClass(variant, className)} {...rest} />;
}
