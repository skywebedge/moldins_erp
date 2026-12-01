'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/layout/AppShell';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { useFirm } from '../../context/FirmContext';
import { useCustomLabels } from '../../context/CustomLabelsContext';
import { useToast } from '../../context/ToastContext';
import {
  Settings,
  Building2,
  Tag,
  Save,
  RotateCcw,
  CheckCircle2,
  Users,
  Search,
  Check,
  ShieldCheck,
  Sliders,
} from 'lucide-react';

const COMMON_UI_ITEMS = [
  { key: 'Sub-contractor Ledger', category: 'Navigation Tab', defaultEn: 'Sub-contractor Ledger' },
  { key: 'Daily Cash Book', category: 'Navigation Tab', defaultEn: 'Daily Cash Book' },
  { key: 'Purchase Bills', category: 'Navigation Tab', defaultEn: 'Purchase Bills' },
  { key: 'Factory Stock Register', category: 'Navigation Tab', defaultEn: 'Factory Stock Register' },
  { key: 'Recipe Master', category: 'Navigation Tab', defaultEn: 'Recipe Master' },
  { key: 'Piece Breakage', category: 'Report / Tab', defaultEn: 'Piece Breakage' },
  { key: 'Party Summary', category: 'Navigation Tab', defaultEn: 'Party Summary' },
  { key: 'Payment Ledger', category: 'Navigation Tab', defaultEn: 'Payment Ledger' },
  { key: 'Maintenance & Repairing', category: 'Navigation Tab', defaultEn: 'Maintenance & Repairing' },
  { key: 'Save', category: 'Button', defaultEn: 'Save' },
  { key: 'Submit', category: 'Button', defaultEn: 'Submit' },
  { key: 'Add New', category: 'Button', defaultEn: 'Add New' },
  { key: 'Record Entry', category: 'Button', defaultEn: 'Record Entry' },
  { key: 'Weight Change', category: 'Button', defaultEn: 'Weight Change' },
  { key: 'Upload Photo', category: 'Button', defaultEn: 'Upload Photo' },
  { key: 'Download Bill', category: 'Button', defaultEn: 'Download Bill' },
  { key: 'Refresh', category: 'Button', defaultEn: 'Refresh' },
];

export default function SystemSettingsPage() {
  const { firm, updateFirm } = useFirm();
  const { customLabels, saveLabels, resetLabels } = useCustomLabels();
  const toast = useToast();

  // Firm Details Form State
  const [firmName, setFirmName] = useState(firm.name || 'Gupta Ji Construction');
  const [firmGstin, setFirmGstin] = useState(firm.gstin || '08BJPPG6453G1ZX');
  const [firmAddress, setFirmAddress] = useState(firm.address || 'E-499 A, JPIA, Amanpura, Kota');
  const [firmPhone, setFirmPhone] = useState(firm.phone || '');
  const [firmEmail, setFirmEmail] = useState(firm.email || '');
  const [savingFirm, setSavingFirm] = useState(false);

  // Custom Labels Form State
  const [labelsState, setLabelsState] = useState<Record<string, string>>({});
  const [searchLabel, setSearchLabel] = useState('');
  const [customKeyInput, setCustomKeyInput] = useState('');
  const [customValInput, setCustomValInput] = useState('');
  const [savingLabels, setSavingLabels] = useState(false);

  useEffect(() => {
    if (firm) {
      setFirmName(firm.name || 'Gupta Ji Construction');
      setFirmGstin(firm.gstin || '08BJPPG6453G1ZX');
      setFirmAddress(firm.address || 'E-499 A, JPIA, Amanpura, Kota');
      setFirmPhone(firm.phone || '');
      setFirmEmail(firm.email || '');
    }
  }, [firm]);

  useEffect(() => {
    setLabelsState({ ...customLabels });
  }, [customLabels]);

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

  const handleLabelChange = (key: string, val: string) => {
    setLabelsState((prev) => ({
      ...prev,
      [key]: val,
    }));
  };

  const handleAddCustomPair = () => {
    if (!customKeyInput.trim() || !customValInput.trim()) return;
    setLabelsState((prev) => ({
      ...prev,
      [customKeyInput.trim()]: customValInput.trim(),
    }));
    setCustomKeyInput('');
    setCustomValInput('');
  };

  const handleSaveAllLabels = async () => {
    setSavingLabels(true);
    try {
      const ok = await saveLabels(labelsState);
      if (ok) {
        toast.success('Custom Button and Tab labels saved and persisted');
      } else {
        toast.error('Failed to persist custom labels');
      }
    } catch {
      toast.error('Error saving custom labels');
    } finally {
      setSavingLabels(false);
    }
  };

  const handleResetLabels = async () => {
    if (confirm('Are you sure you want to reset all custom button and tab labels to defaults?')) {
      await resetLabels();
      setLabelsState({});
      toast.info('All custom labels have been reset to default');
    }
  };

  const filteredItems = useMemo(() => {
    const list = [...COMMON_UI_ITEMS];
    // Add any user-added custom keys
    Object.keys(labelsState).forEach((k) => {
      if (!list.some((it) => it.key === k)) {
        list.push({ key: k, category: 'Custom Item', defaultEn: k });
      }
    });

    if (!searchLabel) return list;
    const q = searchLabel.toLowerCase();
    return list.filter(
      (it) =>
        it.key.toLowerCase().includes(q) ||
        (labelsState[it.key] || '').toLowerCase().includes(q)
    );
  }, [labelsState, searchLabel]);

  return (
    <AppShell activeDivision="FACTORY" activeNav="/settings">
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={[
            { label: 'Moldins ERP', href: '/' },
            { label: 'Settings', href: '/settings' },
          ]}
          title="System & Business Settings"
          description="Manage company registration profile, persistent custom button/tab labels, and users"
          actions={
            <Link href="/settings/users">
              <Button variant="secondary" size="sm" icon={<Users className="w-4 h-4" />}>
                <span>Manage Users & Roles</span>
              </Button>
            </Link>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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

          {/* SECTION 2: CUSTOM BUTTON & TAB LABELS */}
          <Card className="p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-brand" />
                <div>
                  <h2 className="text-base font-semibold text-text-primary">
                    Custom Button & Tab Labels
                  </h2>
                  <p className="text-xs text-text-muted">
                    Rename any button or tab to suit your preferred terminology
                  </p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleResetLabels}
                icon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                <span>Reset All</span>
              </Button>
            </div>

            {/* Search Filter */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-3 text-text-muted" />
              <input
                type="text"
                placeholder="Search buttons or tabs..."
                value={searchLabel}
                onChange={(e) => setSearchLabel(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-surface border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand"
              />
            </div>

            {/* Labels Table */}
            <div className="overflow-x-auto max-h-[360px] overflow-y-auto border border-border rounded">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface sticky top-0 border-b border-border z-10">
                  <tr>
                    <th className="p-2.5 font-semibold text-text-muted">Original / Default Name</th>
                    <th className="p-2.5 font-semibold text-text-muted">Category</th>
                    <th className="p-2.5 font-semibold text-text-muted">Custom Label (Your Name)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {filteredItems.map((item) => {
                    const currentVal = labelsState[item.key] ?? '';
                    return (
                      <tr key={item.key} className="hover:bg-surface-hover">
                        <td className="p-2.5 font-medium text-text-primary">
                          {item.key}
                        </td>
                        <td className="p-2.5 text-text-muted">
                          <span className="px-1.5 py-0.5 rounded bg-surface border border-border text-[10px]">
                            {item.category}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            placeholder={item.defaultEn}
                            value={currentVal}
                            onChange={(e) => handleLabelChange(item.key, e.target.value)}
                            className="w-full px-2 py-1 text-xs bg-page border border-border rounded focus:outline-none focus:ring-1 focus:ring-brand font-medium text-text-primary"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Add Custom Label Pair */}
            <div className="pt-2 border-t border-border">
              <label className="block text-xs font-semibold text-text-primary mb-1.5">
                + Add Custom Button / Tab Override
              </label>
              <div className="flex gap-2 items-center">
                <input
                  type="text"
                  placeholder="Original button/tab text"
                  value={customKeyInput}
                  onChange={(e) => setCustomKeyInput(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-surface border border-border rounded"
                />
                <input
                  type="text"
                  placeholder="New custom text"
                  value={customValInput}
                  onChange={(e) => setCustomValInput(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-surface border border-border rounded"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddCustomPair}
                >
                  <span>Add</span>
                </Button>
              </div>
            </div>

            <div className="pt-2">
              <Button
                variant="primary"
                onClick={handleSaveAllLabels}
                loading={savingLabels}
                icon={<Save className="w-4 h-4" />}
              >
                <span>Save All Custom Labels</span>
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
