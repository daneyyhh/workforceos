import Link from 'next/link';

export function ForgotPasswordLink({ href = '/forgot-password' }: { href?: string }) {
  return (
    <Link
      href={href}
      className="rounded-sm text-sm font-medium text-[#2563EB] transition-colors hover:text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 motion-reduce:transition-none"
    >
      Forgot password?
    </Link>
  );
}
