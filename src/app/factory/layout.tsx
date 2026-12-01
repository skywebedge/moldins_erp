import React from 'react';
import { AppShell } from '../../components/layout/AppShell';

export default function FactoryLayout({ children }: { children: React.ReactNode }) {
  return <AppShell activeDivision="FACTORY">{children}</AppShell>;
}
