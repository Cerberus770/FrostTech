import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface InstallmentFormPdfInput {
  appId?: string;
  fullName: string;
  address?: string;
  phone?: string;
  email?: string;
  employer?: string;
  income?: string;
  acUnit: string;
  capacity?: string;
  totalContractPrice: number;
  downpayment: number;
  term: number;
  startDate?: string;
}

const fmtPhp = (val: number) =>
  `PHP ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function drawFrostTechHeader(doc: jsPDF, pageWidth: number) {
  doc.setFillColor(5, 46, 128);
  doc.rect(36, 22, 26, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FT', 49, 39, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('FROST TECH COOLING SOLUTIONS CO.', 72, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Airconditioning and Maintenance Services', 72, 40);
  doc.text('Business Permit No.: B-1004311-00107   |   TIN No.: 800-504-443-00000', 72, 50);
  doc.text('Email: service.ftcsolution@gmail.com', 72, 60);

  doc.setDrawColor(5, 46, 128);
  doc.setLineWidth(1.2);
  doc.line(36, 68, pageWidth - 36, 68);
}

function drawFrostTechFooter(doc: jsPDF, pageWidth: number, pageHeight: number) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Zone 2 Upper Solana, Jasaan, Misamis Oriental 9003 Philippines',
    pageWidth / 2,
    pageHeight - 28,
    { align: 'center' }
  );
  doc.text(
    'Mobile Nos.: (+63) 15044 - 2842 | https://www.facebook.com/FrostTechCoolingSolutionsCo',
    pageWidth / 2,
    pageHeight - 18,
    { align: 'center' }
  );
}

export function generateInstallmentApplicationPdf(input: InstallmentFormPdfInput) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const left = 40;
  const right = pageWidth - 40;

  const cleanAddress = (input.address || '').split('| COORDS:')[0].trim() || '_______________________________';
  const extractedHp =
    input.capacity ||
    (input.acUnit.match(/(\d+(?:\.\d+)?\s*HP)/i)?.[1] ?? '__________');
  const totalContract = Math.max(0, Number(input.totalContractPrice) || 0);
  const downpayment = Math.max(0, Number(input.downpayment) || 0);
  const financedPrincipal = Math.max(0, totalContract - downpayment);
  const term = Math.max(1, Number(input.term) || 6);
  const monthlyRate = 0.0204;
  const monthlyPrincipal = financedPrincipal / term;
  const monthlyInterest = financedPrincipal * monthlyRate;
  const monthlyTotal = monthlyPrincipal + monthlyInterest;
  const totalInterest = monthlyInterest * term;
  const financeChargeTotal = financedPrincipal + totalInterest;

  // ==========================================
  // PAGE 1: ANNEX A — APPLICATION FORM
  // ==========================================
  drawFrostTechHeader(doc, pageWidth);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Annex A', right, 82, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text('AIR CONDITIONING INSTALLMENT APPLICATION FORM', pageWidth / 2, 100, { align: 'center' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.text('Please fill out all fields clearly. Attach the complete requirements upon submission.', left, 118);

  let y = 138;
  const lineField = (label: string, value: string, yPos: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(label, left, yPos);
    const labelW = doc.getTextWidth(label) + 4;
    if (value) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(5, 46, 128);
      doc.text(value, left + labelW, yPos);
    }
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.6);
    doc.line(left + labelW, yPos + 2, right, yPos + 2);
  };

  // Section 1
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('1. APPLICANT INFORMATION', left, y);
  y += 16;
  lineField('Full Name:', input.fullName || '', y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Sex: [  ] Male  [  ] Female      Marital Status: [  ] Single  [  ] Married  [  ] Widowed', left, y);
  y += 18;
  doc.text('Date of Birth: ________________________    Religion: ________________________', left, y);
  y += 18;
  lineField('Present Address:', cleanAddress, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Length of Stay at Address: ________ years   Status: [  ] Owned  [  ] Rented  [  ] Living w/ Parents', left, y);
  y += 18;
  lineField('Mobile No:', input.phone || '', y);
  y += 18;
  lineField('Email:', input.email || '', y);
  y += 18;
  lineField('Facebook:', '', y);

  // Section 2
  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('2. EMPLOYMENT & INCOME', left, y);
  y += 16;
  lineField('Employer / Business Name:', input.employer || '', y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Position: ________________________   Sector: [  ] Private  [  ] Government  [  ] Self-Employed', left, y);
  y += 18;
  doc.text('Years of Work: ______________   Telephone No.: ________________________', left, y);
  y += 18;
  lineField('Employer Address:', '', y);
  y += 18;
  lineField('Monthly Net Income:', input.income ? `PHP ${input.income}` : '', y);

  // Section 3
  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('3. UNIT & INSTALLMENT PLAN', left, y);
  y += 16;
  lineField('AC Brand / Model:', input.acUnit || '', y);
  y += 18;
  lineField('Unit Capacity:', extractedHp, y);
  y += 18;
  lineField('Total Contract Price:', fmtPhp(totalContract), y);
  y += 18;
  lineField('Downpayment:', fmtPhp(downpayment), y);

  // Section 4
  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('4. COLLATERAL & REFERENCES', left, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Collateral Provided: [  ] PDCs   [  ] Original ID   [  ] ATM   [  ] Others: _______________', left, y);
  y += 18;
  doc.text('Reference 1: _______________________  Relationship: ____________  Contact No.: _____________', left, y);
  y += 18;
  doc.text('Reference 2: _______________________  Relationship: ____________  Contact No.: _____________', left, y);

  // Section 5
  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('5. DECLARATION & AUTHORIZATION', left, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const declText =
    'I hereby certify that the information provided above is true and correct. I authorize the Seller to verify my employment and credit standing. I understand that any false statement may result in the disapproval of my application or the immediate cancellation of my installment contract.';
  doc.text(doc.splitTextToSize(declText, right - left), left, y);

  y += 52;
  doc.setDrawColor(100, 116, 139);
  doc.line(right - 210, y, right, y);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.text('(Signature of Borrower Over Printed Name)', right - 105, y + 12, { align: 'center' });
  if (input.fullName) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(5, 46, 128);
    doc.text(input.fullName.toUpperCase(), right - 105, y - 4, { align: 'center' });
  }

  y += 32;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.text('CERTIFIED CORRECT:', right - 210, y);
  y += 22;
  doc.line(right - 210, y, right, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('CLIFERED L. CUÑADO', right - 105, y - 4, { align: 'center' });
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.text('(Signature of Creditor/Authorized Rep. Over Printed Name)', right - 105, y + 11, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.text('Co-Proprietorship', right - 105, y + 22, { align: 'center' });

  drawFrostTechFooter(doc, pageWidth, pageHeight);

  // ==========================================
  // PAGE 2: ANNEX A-1 — STATEMENT ON INSTALLMENT TRANSACTION
  // ==========================================
  doc.addPage();
  drawFrostTechHeader(doc, pageWidth);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Annex A-1', right, 82, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('STATEMENT ON INSTALLMENT TRANSACTION', pageWidth / 2, 100, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('AIRCONDITIONING CREDIT TERMS AND CONDITIONS', pageWidth / 2, 113, { align: 'center' });

  const today = input.startDate ? new Date(input.startDate) : new Date();
  const validToday = isNaN(today.getTime()) ? new Date() : today;
  const dayStr = String(validToday.getDate());
  const monthStr = validToday.toLocaleDateString('en-US', { month: 'long' });
  const yearStr = String(validToday.getFullYear());

  y = 136;
  doc.setFontSize(9.5);
  doc.text(`This Agreement is made this ${dayStr} day of ${monthStr}, ${yearStr}.`, left, y);
  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.text('Seller / Provider: FROST TECH COOLING SOLUTIONS CO.', left, y);
  y += 16;
  lineField('Name of Borrower:', input.fullName || '', y);
  y += 18;
  lineField('Installation Address:', cleanAddress, y);

  y += 24;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('1. EQUIPMENT DESCRIPTION', left, y);
  y += 15;
  lineField('   Unit Type / Model:', input.acUnit || '', y);
  y += 16;
  lineField('   Serial Number:', '', y);
  y += 16;
  lineField('   Capacity:', extractedHp, y);

  y += 22;
  const amtRow = (label: string, amountText: string, yPos: number, boldVal = true) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(label, left, yPos);
    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setTextColor(5, 46, 128);
    doc.text(amountText, right - 10, yPos, { align: 'right' });
    doc.setDrawColor(148, 163, 184);
    doc.line(right - 130, yPos + 2, right, yPos + 2);
  };

  amtRow('2. PRINCIPAL AMOUNT (Air Conditioning Unit w/ Free Installation)', fmtPhp(totalContract), y);
  y += 18;
  amtRow('3. DOWNPAYMENT', fmtPhp(downpayment), y);
  y += 18;
  amtRow('4. TOTAL AMOUNT (Financed Principal)', fmtPhp(financedPrincipal), y);
  y += 18;
  amtRow('5. FINANCE CHARGE (Total Payable w/ Interest)', fmtPhp(financeChargeTotal), y);

  y += 22;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('6. SCHEDULE OF PAYMENT', left, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(
    `Total Installment Payments Payable for ${term} months at ${fmtPhp(monthlyTotal)} each installment starting from installation.`,
    left + 12,
    y
  );

  // Schedule Table
  const scheduleRows = Array.from({ length: term }, (_, i) => {
    const due = new Date(validToday);
    due.setMonth(due.getMonth() + i + 1);
    return [
      `Month ${i + 1} (${due.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})`,
      fmtPhp(monthlyPrincipal),
      fmtPhp(monthlyInterest),
      fmtPhp(monthlyTotal),
    ];
  });
  scheduleRows.push(['TOTAL', fmtPhp(financedPrincipal), fmtPhp(totalInterest), fmtPhp(financeChargeTotal)]);

  autoTable(doc, {
    startY: y + 10,
    head: [['Monthly Installment', 'Amount', 'Interest (2.04%)', 'Total Amount']],
    body: scheduleRows,
    theme: 'grid',
    headStyles: { fillColor: [5, 46, 128], textColor: [255, 255, 255], fontSize: 8, halign: 'center' },
    styles: { fontSize: 7.5, cellPadding: 3.5, halign: 'right' },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
    margin: { left, right: 40 },
  });

  const afterTableY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 24 : pageHeight - 130;
  if (afterTableY < pageHeight - 90) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('CERTIFIED CORRECT:', right - 180, afterTableY);
    doc.line(right - 180, afterTableY + 22, right, afterTableY + 22);
    doc.text('CLIFERED L. CUÑADO', right - 90, afterTableY + 18, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Co-Proprietorship', right - 90, afterTableY + 32, { align: 'center' });
  }

  drawFrostTechFooter(doc, pageWidth, pageHeight);

  // ==========================================
  // PAGE 3: ANNEX B — TERMS AND CONDITIONS
  // ==========================================
  doc.addPage();
  drawFrostTechHeader(doc, pageWidth);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Annex B', right, 82, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('TERMS AND CONDITIONS', pageWidth / 2, 100, { align: 'center' });

  const terms = [
    '1. The air conditioning unit remains the legal property of the Seller until the final installment is paid in full. Upon full payment, ownership is automatically transferred to the Buyer.',
    '2. If the Buyer fails to pay an installment within seven (7) days of the due date, the Seller reserves the right to charge a late penalty or temporarily remove the unit until the balance is updated.',
    '3. The Seller guarantees professional installation. Any leaks or electrical issues arising from the installation are covered under a warranty period.',
    '4. The Buyer agrees to provide the Seller or its authorized technicians access to the installation site for unit inspection, maintenance, or repossession in the event of default.',
    '5. To maintain the validity of the installation warranty, the Buyer must ensure the unit undergoes professional cleaning every four months. Damages caused by accumulated dirt or lack of maintenance are not covered.',
    '6. The Buyer shall not move, reinstall, or transfer the unit to a different location or address without the prior written consent of the Seller until the unit is fully paid.',
    '7. Any repair, modification, or opening of the unit by a technician not authorized by the Seller during the installment period shall void all warranties and may be considered a breach of contract.',
    '8. The Buyer is responsible for the proper use and care of the unit. Damage caused by power surges (without a voltage regulator), accidents, fire, and natural disasters shall be the sole responsibility of the Buyer.',
    '9. In the event that the Buyer fails to pay two (2) consecutive installments, the entire remaining balance shall become immediately due and demandable without further notice.',
    '10. If the Seller is forced to repossess the unit due to non-payment, the Buyer agrees to pay for the labor costs of the dismantling and any legal fees incurred during the collection process.',
    '11. Installment payments and downpayments are non-refundable if the unit is repossessed due to default, as these shall be applied as "rental fees" for the period the unit was in the Buyer\'s possession.',
    '12. The Buyer is encouraged to provide adequate protection for the unit. The Seller is not liable for loss or theft of the unit once it has been installed and turned over to the Buyer.',
  ];

  let ty = 122;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  for (const t of terms) {
    const wrapped = doc.splitTextToSize(t, right - left);
    doc.text(wrapped, left, ty);
    ty += wrapped.length * 11 + 5;
  }

  ty += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Signed this ${dayStr} day of ${monthStr}, ${yearStr} at Jasaan, Misamis Oriental.`,
    left,
    ty
  );
  ty += 34;
  doc.line(left, ty, left + 220, ty);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(5, 46, 128);
  if (input.fullName) doc.text(input.fullName.toUpperCase(), left + 110, ty - 4, { align: 'center' });
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8);
  doc.text('(Signature of Borrower Over Printed Name)', left + 110, ty + 12, { align: 'center' });

  ty += 34;
  doc.setFont('helvetica', 'normal');
  doc.text('WITNESSED BY:   _____________________________     _____________________________', left, ty);

  drawFrostTechFooter(doc, pageWidth, pageHeight);

  const safeName = (input.fullName || 'Customer').replace(/\s+/g, '_');
  doc.save(`FrostTech_Installment_Application_${input.appId || safeName}.pdf`);
}
