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
  FileText,
  ShieldCheck,
  Phone,
  Mail,
  MapPin,
  ArrowRight,
  FolderOpen,
  Landmark,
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* LEFT: FIRM BUSINESS DETAILS */}
          <Card className="lg:col-span-2 p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-brand/10 border border-brand/20 flex items-center justify-center text-brand shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-text-primary">
                    Firm Profile & Tax Registration
                  </h2>
                  <p className="text-xs text-text-muted">
                    Used across all vouchers, payment receipts, sales bills, challans, and reports
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                Active Profile
              </span>
            </div>

            <form onSubmit={handleSaveFirm} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <FormField
                    label="Firm / Business Name"
                    value={firmName}
                    onChange={(e) => setFirmName(e.target.value)}
                    placeholder="e.g. Gupta Ji Construction"
                  />
                </div>

                <FormField
                  label="GST Registration Number (GSTIN)"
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

                <div className="sm:col-span-2">
                  <FormField
                    label="Registered Business Address"
                    value={firmAddress}
                    onChange={(e) => setFirmAddress(e.target.value)}
                    placeholder="e.g. E-499 A, JPIA, Amanpura, Kota"
                  />
                </div>

                <div className="sm:col-span-2">
                  <FormField
                    label="Official Email Address"
                    type="email"
                    value={firmEmail}
                    onChange={(e) => setFirmEmail(e.target.value)}
                    placeholder="e.g. info@guptajiconstruction.com"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-border flex items-center justify-between gap-3">
                <span className="text-xs text-text-muted">
                  Changes sync automatically across all printed bills & vouchers.
                </span>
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

          {/* RIGHT: LIVE LETTERHEAD PREVIEW + QUICK ACCESS */}
          <div className="space-y-6">
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <FileText className="w-4 h-4 text-brand" />
                <div>
                  <h3 className="text-sm font-semibold text-text-primary">
                    Bill & Voucher Header Preview
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    Live preview for printed invoices & challans
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-dashed border-brand/30 bg-page/70 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-brand">
                  Tax Invoice / Delivery Challan
                </div>
                <div className="text-base font-bold text-text-primary leading-tight">
                  {firmName.trim() || 'Your Firm Name'}
                </div>
                <div className="space-y-1 text-xs text-text-secondary pt-1">
                  <div className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-text-muted shrink-0 mt-0.5" />
                    <span>{firmAddress.trim() || 'Registered business address'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    <Landmark className="w-3.5 h-3.5 text-text-muted shrink-0" />
                    <span>GSTIN: {firmGstin.trim() || '—'}</span>
                  </div>
                  {firmPhone.trim() && (
                    <div className="flex items-center gap-1.5 font-mono text-[11px]">
                      <Phone className="w-3.5 h-3.5 text-text-muted shrink-0" />
                      <span>{firmPhone.trim()}</span>
                    </div>
                  )}
                  {firmEmail.trim() && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <Mail className="w-3.5 h-3.5 text-text-muted shrink-0" />
                      <span>{firmEmail.trim()}</span>
                    </div>
                  )}
                </div>
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-semibold text-text-primary border-b border-border pb-2.5">
                Quick Administration
              </h3>
              <div className="space-y-2">
                <Link
                  href="/settings/users"
                  className="flex items-center justify-between p-3 rounded-lg border border-border bg-page/40 hover:bg-page hover:border-brand/40 transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-brand" />
                    <div>
                      <div className="text-xs font-semibold text-text-primary">
                        Staff & Access Control
                      </div>
                      <div className="text-[11px] text-text-muted">
                        Manage users, roles & permissions
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-brand transition-colors" />
                </Link>

                <Link
                  href="/factory/documents"
                  className="flex items-center justify-between p-3 rounded-lg border border-border bg-page/40 hover:bg-page hover:border-brand/40 transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <FolderOpen className="w-4 h-4 text-brand" />
                    <div>
                      <div className="text-xs font-semibold text-text-primary">
                        Documents & Certificates
                      </div>
                      <div className="text-[11px] text-text-muted">
                        Company GST, PAN & registration files
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-brand transition-colors" />
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
