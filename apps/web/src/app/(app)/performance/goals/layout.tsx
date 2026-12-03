import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Performance Goals",
    template: '%s | WorkforceOS',
  },
  description: "Track department and individual objectives, key results, and completion progress.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
