import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tracking-wide transition-colors',
  {
    variants: {
      variant: {
        default:  'bg-[#18181B] border border-white/[0.09] text-[#E4E4E7]',
        buy:      'bg-[#18181B] border border-white/[0.09] text-[#34D399]',
        sell:     'bg-[#18181B] border border-white/[0.09] text-[#F87171]',
        warning:  'bg-[#18181B] border border-white/[0.09] text-[#D4D4D8]',
        muted:    'bg-[#141417] border border-white/[0.07] text-[#A1A1AA]',
        success:  'bg-[#18181B] border border-white/[0.09] text-[#E4E4E7]',
        danger:   'bg-[#18181B] border border-white/[0.09] text-[#F87171]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants }
