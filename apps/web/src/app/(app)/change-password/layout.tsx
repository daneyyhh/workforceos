import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: {
    default: "Change Password",
    template: '%s | WorkforceOS',
  },
  description: "Update your WorkforceOS account password and security credentials.",
};

export default function RouteMetadataLayout({ children }: { children: ReactNode }) {
  return children;
}
