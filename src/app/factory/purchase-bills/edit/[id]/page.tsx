'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { PurchaseBillForm } from '../../../../../components/factory/PurchaseBillForm';

export default function EditPurchaseBillPage() {
  const params = useParams();
  const id = params.id as string;
  return <PurchaseBillForm billId={id} />;
}
