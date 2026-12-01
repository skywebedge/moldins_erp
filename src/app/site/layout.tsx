import React from 'react';
import { AppShell } from '../../components/layout/AppShell';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <AppShell activeDivision="SITE">{children}</AppShell>;
}
