export interface ErpTabOption {
  href: string;
  labelEn: string;
  labelHi: string;
  groupEn: string;
  groupHi: string;
  division: 'FACTORY' | 'SITE';
}

export const ALL_ERP_TABS: ErpTabOption[] = [
  // Factory: Dashboard & Masters
  { href: '/factory/dashboard', labelEn: 'Dashboard', labelHi: 'डैशबोर्ड', groupEn: 'Dashboard & Masters', groupHi: 'डैशबोर्ड एवं मास्टर्स', division: 'FACTORY' },
  { href: '/factory/products', labelEn: 'Product Master', labelHi: 'उत्पाद मास्टर', groupEn: 'Dashboard & Masters', groupHi: 'डैशबोर्ड एवं मास्टर्स', division: 'FACTORY' },
  { href: '/factory/raw-materials', labelEn: 'Raw Material Master', labelHi: 'कच्चा माल मास्टर', groupEn: 'Dashboard & Masters', groupHi: 'डैशबोर्ड एवं मास्टर्स', division: 'FACTORY' },
  { href: '/factory/recipes', labelEn: 'Recipe Master', labelHi: 'रेसिपी मास्टर', groupEn: 'Dashboard & Masters', groupHi: 'डैशबोर्ड एवं मास्टर्स', division: 'FACTORY' },

  // Factory: Production & Plant
  { href: '/factory/material-entry', labelEn: 'Material Inward / Usage', labelHi: 'कच्चा माल आवक / खपत', groupEn: 'Production & Plant', groupHi: 'उत्पादन एवं प्लांट', division: 'FACTORY' },
  { href: '/factory/production', labelEn: 'Daily Production', labelHi: 'दैनिक उत्पादन', groupEn: 'Production & Plant', groupHi: 'उत्पादन एवं प्लांट', division: 'FACTORY' },
  { href: '/factory/breakage-electricity', labelEn: 'Breakage & Electricity', labelHi: 'टूट-फूट व बिजली', groupEn: 'Production & Plant', groupHi: 'उत्पादन एवं प्लांट', division: 'FACTORY' },
  { href: '/factory/low-stock', labelEn: 'Low Stock & Forecast', labelHi: 'स्टॉक कमी व पूर्वानुमान', groupEn: 'Production & Plant', groupHi: 'उत्पादन एवं प्लांट', division: 'FACTORY' },
  { href: '/factory/stock', labelEn: 'Stock Register', labelHi: 'स्टॉक रजिस्टर', groupEn: 'Production & Plant', groupHi: 'उत्पादन एवं प्लांट', division: 'FACTORY' },

  // Factory: Sales & Dispatch
  { href: '/factory/quotations', labelEn: 'Enquiry & Quotation', labelHi: 'पूछताछ व कोटेशन', groupEn: 'Sales & Dispatch', groupHi: 'बिक्री एवं डिस्पैच', division: 'FACTORY' },
  { href: '/factory/orders', labelEn: 'Orders & PO (Pending)', labelHi: 'ऑर्डर व पार्टी PO', groupEn: 'Sales & Dispatch', groupHi: 'बिक्री एवं डिस्पैच', division: 'FACTORY' },
  { href: '/factory/challan', labelEn: 'Delivery Challan', labelHi: 'डिलीवरी चालान', groupEn: 'Sales & Dispatch', groupHi: 'बिक्री एवं डिस्पैच', division: 'FACTORY' },
  { href: '/factory/gst-billing', labelEn: 'GST Billing', labelHi: 'GST बिलिंग', groupEn: 'Sales & Dispatch', groupHi: 'बिक्री एवं डिस्पैच', division: 'FACTORY' },
  { href: '/factory/purchase-bills', labelEn: 'Purchase Bills', labelHi: 'Purchase Bills', groupEn: 'Sales & Dispatch', groupHi: 'बिक्री एवं डिस्पैच', division: 'FACTORY' },

  // Factory: Labour & Expenses
  { href: '/factory/attendance', labelEn: 'HR & Attendance', labelHi: 'हाजिरी व मजदूरी', groupEn: 'Labour & Expenses', groupHi: 'श्रम एवं खर्चे', division: 'FACTORY' },
  { href: '/factory/rentals', labelEn: 'Factory Rental', labelHi: 'फैक्ट्री किराया', groupEn: 'Labour & Expenses', groupHi: 'श्रम एवं खर्चे', division: 'FACTORY' },
  { href: '/factory/maintenance', labelEn: 'Maintenance & Repair', labelHi: 'मशीन मरम्मत', groupEn: 'Labour & Expenses', groupHi: 'श्रम एवं खर्चे', division: 'FACTORY' },
  { href: '/factory/item-issues', labelEn: 'Product Issue Register', labelHi: 'सामान निर्गम रजिस्टर', groupEn: 'Labour & Expenses', groupHi: 'श्रम एवं खर्चे', division: 'FACTORY' },
  { href: '/factory/sub-contractors', labelEn: 'Sub-contractor Ledger', labelHi: 'ठेकेदार लेजर', groupEn: 'Labour & Expenses', groupHi: 'श्रम एवं खर्चे', division: 'FACTORY' },
  { href: '/factory/expenses', labelEn: 'Daily Expense Sheet', labelHi: 'दैनिक खर्च', groupEn: 'Labour & Expenses', groupHi: 'श्रम एवं खर्चे', division: 'FACTORY' },

  // Factory: Money Control & Reports
  { href: '/factory/payments', labelEn: 'Payments & Ledgers', labelHi: 'भुगतान व लेजर', groupEn: 'Money Control & Reports', groupHi: 'रोकड़ नियंत्रण एवं रिपोर्ट्स', division: 'FACTORY' },
  { href: '/factory/party-summary', labelEn: 'Party Summary', labelHi: 'पार्टी समरी', groupEn: 'Money Control & Reports', groupHi: 'रोकड़ नियंत्रण एवं रिपोर्ट्स', division: 'FACTORY' },
  { href: '/factory/money-control', labelEn: 'Owner Money Control', labelHi: 'ओनर रोकड़ नियंत्रण', groupEn: 'Money Control & Reports', groupHi: 'रोकड़ नियंत्रण एवं रिपोर्ट्स', division: 'FACTORY' },
  { href: '/factory/reports', labelEn: 'Factory Reports', labelHi: 'फैक्ट्री रिपोर्ट्स', groupEn: 'Money Control & Reports', groupHi: 'रोकड़ नियंत्रण एवं रिपोर्ट्स', division: 'FACTORY' },

  // Site Tabs
  { href: '/site/dashboard', labelEn: 'Site Dashboard', labelHi: 'साइट डैशबोर्ड', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/masters', labelEn: 'Site Master (Work Orders)', labelHi: 'साइट मास्टर', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/purchases', labelEn: 'Purchase Challan & Inventory', labelHi: 'खरीद चालान', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/measurements', labelEn: 'Measurement & Payment', labelHi: 'माप पुस्तिका (MB)', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/payments', labelEn: 'Labour & Sub Contractor Payments', labelHi: 'साइट भुगतान', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/vehicles', labelEn: 'Vehicle & Diesel Logs', labelHi: 'वाहन व डीजल लॉग', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/maintenance', labelEn: 'Site Maintenance', labelHi: 'साइट मरम्मत', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/expenses', labelEn: 'Site Expenses', labelHi: 'साइट दैनिक खर्चे', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
  { href: '/site/reports', labelEn: 'Site Cost Reports', labelHi: 'साइट लागत रिपोर्ट्स', groupEn: 'Construction Site', groupHi: 'निर्माण साइट', division: 'SITE' },
];
