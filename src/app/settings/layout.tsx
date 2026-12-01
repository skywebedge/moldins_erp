import React from 'react';
import { AppShell } from '../../components/layout/AppShell';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <AppShell activeDivision="FACTORY">{children}</AppShell>;
}
