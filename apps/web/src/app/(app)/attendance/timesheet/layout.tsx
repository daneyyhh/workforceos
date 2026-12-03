import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Attendance Timesheets",
    template: '%s | WorkforceOS',
  },
  description: "Review worked hours, break durations, and monthly timesheet totals.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
