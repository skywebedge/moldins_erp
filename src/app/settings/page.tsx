'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/layout/AppShell';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { useFirm } from '../../context/FirmContext';
import { useToast } from '../../context/ToastContext';
import {
  Building2,
  Save,
  Users,
} from 'lucide-react';

export default function SystemSettingsPage() {
  const { firm, updateFirm } = useFirm();
  const toast = useToast();

  // Firm Details Form State
  const [firmName, setFirmName] = useState(firm.name || 'Gupta Ji Construction');
  const [firmGstin, setFirmGstin] = useState(firm.gstin || '08BJPPG6453G1ZX');
  const [firmAddress, setFirmAddress] = useState(firm.address || 'E-499 A, JPIA, Amanpura, Kota');
  const [firmPhone, setFirmPhone] = useState(firm.phone || '');
  const [firmEmail, setFirmEmail] = useState(firm.email || '');
  const [savingFirm, setSavingFirm] = useState(false);

  useEffect(() => {
    if (firm) {
      setFirmName(firm.name || 'Gupta Ji Construction');
      setFirmGstin(firm.gstin || '08BJPPG6453G1ZX');
      setFirmAddress(firm.address || 'E-499 A, JPIA, Amanpura, Kota');
      setFirmPhone(firm.phone || '');
      setFirmEmail(firm.email || '');
    }
  }, [firm]);

  const handleSaveFirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFirm(true);
    try {
      const ok = await updateFirm({
        name: firmName.trim(),
        gstin: firmGstin.trim(),
        address: firmAddress.trim(),
        phone: firmPhone.trim(),
        email: firmEmail.trim(),
      });
      if (ok) {
        toast.success('Firm business details updated successfully');
      } else {
        toast.error('Failed to update firm details on server');
      }
    } catch {
      toast.error('Error saving firm details');
    } finally {
      setSavingFirm(false);
    }
  };

  return (
    <AppShell activeDivision="FACTORY" activeNav="/settings">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Settings', href: '/settings' },
          ]}
          title="System & Business Settings"
          description="Manage company registration profile and users"
          actions={
            <Link href="/settings/users">
              <Button variant="secondary" size="sm" icon={<Users className="w-4 h-4" />}>
                <span>Manage Users & Roles</span>
              </Button>
            </Link>
          }
        />

        <div className="max-w-2xl">
          {/* SECTION 1: FIRM BUSINESS DETAILS */}
          <Card className="p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <Building2 className="w-5 h-5 text-brand" />
              <div>
                <h2 className="text-base font-semibold text-text-primary">
                  Firm Profile & Tax Registration
                </h2>
                <p className="text-xs text-text-muted">
                  Used across all vouchers, payment receipts, GST bills, and reports
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveFirm} className="space-y-4">
              <FormField
                label="Firm / Business Name"
                required
                value={firmName}
                onChange={(e) => setFirmName(e.target.value)}
                placeholder="e.g. Gupta Ji Construction"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  label="GST Registration Number (GSTIN)"
                  required
                  value={firmGstin}
                  onChange={(e) => setFirmGstin(e.target.value)}
                  placeholder="e.g. 08BJPPG6453G1ZX"
                  className="font-mono uppercase"
                />

                <FormField
                  label="Business Contact Phone"
                  value={firmPhone}
                  onChange={(e) => setFirmPhone(e.target.value)}
                  placeholder="e.g. +91 98290 12345"
                />
              </div>

              <FormField
                label="Registered Business Address"
                required
                value={firmAddress}
                onChange={(e) => setFirmAddress(e.target.value)}
                placeholder="e.g. E-499 A, JPIA, Amanpura, Kota"
              />

              <FormField
                label="Official Email Address (Optional)"
                type="email"
                value={firmEmail}
                onChange={(e) => setFirmEmail(e.target.value)}
                placeholder="e.g. info@guptajiconstruction.com"
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  loading={savingFirm}
                  icon={<Save className="w-4 h-4" />}
                >
                  <span>Save Firm Details</span>
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
