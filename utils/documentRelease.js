const fs = require('fs');
const path = require('path');

const GENERATED_DOCUMENT_DIR = path.join(__dirname, '..', 'public', 'uploads', 'generated-documents');

const escapePdfText = (value) => String(value || '')
  .replace(/\\/g, '\\\\')
  .replace(/\(/g, '\\(')
  .replace(/\)/g, '\\)');

const wrapText = (value, maxChars = 84) => {
  const text = String(value || '').trim();
  if (!text) return [''];

  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  words.forEach((word) => {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxChars) {
      current = next;
      return;
    }

    if (current) {
      lines.push(current);
    }
    current = word;
  });

  if (current) {
    lines.push(current);
  }

  return lines;
};

const buildPdfBuffer = (lines) => {
  const contentLines = ['BT', '/F1 12 Tf', '48 792 Td'];
  let isFirstLine = true;

  lines.forEach((line) => {
    if (!isFirstLine) {
      contentLines.push('0 -18 Td');
    }
    contentLines.push(`(${escapePdfText(line)}) Tj`);
    isFirstLine = false;
  });

  contentLines.push('ET');
  const content = `${contentLines.join('\n')}\n`;

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Count 1 /Kids [3 0 R] >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(content, 'binary')} >>\nstream\n${content}endstream\nendobj\n`
  ];

  let pdf = '%PDF-1.4\n%\xFF\xFF\xFF\xFF\n';
  const offsets = [0];

  objects.forEach((object) => {
    offsets.push(Buffer.byteLength(pdf, 'binary'));
    pdf += object;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'binary');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, 'binary');
};

const ensureGeneratedDocumentDir = async () => {
  await fs.promises.mkdir(GENERATED_DOCUMENT_DIR, { recursive: true });
};

const buildReleaseLines = (payload) => {
  const issuedOn = new Date().toLocaleString();
  return [
    'Barangay San Antonio Document Release',
    '',
    `Request Code: ${payload.requestCode}`,
    `Document Type: ${payload.documentTitle}`,
    `Resident Name: ${payload.fullName}`,
    `Email Address: ${payload.email || 'Not provided'}`,
    `Contact Number: ${payload.contactNumber || 'Not provided'}`,
    `Resident ID: ${payload.residentIdNumber || 'Not generated'}`,
    `Digital Code: ${payload.residentDigitalCode || 'Not generated'}`,
    `Delivery Mode: ${payload.deliveryMode || 'pickup'}`,
    '',
    'Purpose',
    ...wrapText(payload.purpose || 'No purpose supplied.'),
    '',
    'Resident Address',
    ...wrapText(payload.address || 'No resident address on file.'),
    '',
    'Barangay Response',
    ...wrapText(payload.adminResponse || 'Document request approved for release by the barangay office.'),
    '',
    `Issued At: ${issuedOn}`,
    'This release file was generated automatically by the Barangay San Antonio system.'
  ];
};

const removeGeneratedDocument = async (filePath) => {
  const relative = String(filePath || '').trim().replace(/\\/g, '/');
  if (!relative) {
    return;
  }

  const normalized = relative.replace(/^\/+/, '');
  const targetPath = path.join(__dirname, '..', 'public', normalized);
  const publicRoot = path.join(__dirname, '..', 'public');
  if (!targetPath.startsWith(publicRoot) || !fs.existsSync(targetPath)) {
    return;
  }

  await fs.promises.unlink(targetPath);
};

const generateDocumentReleasePdf = async (payload) => {
  await ensureGeneratedDocumentDir();

  const safeCode = String(payload.requestCode || 'document-release')
    .replace(/[^a-z0-9_-]/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();

  const fileName = `${safeCode || 'document-release'}-${Date.now()}.pdf`;
  const filePath = path.join(GENERATED_DOCUMENT_DIR, fileName);
  const pdfBuffer = buildPdfBuffer(buildReleaseLines(payload));

  await fs.promises.writeFile(filePath, pdfBuffer);

  return {
    fileName,
    filePath: `/uploads/generated-documents/${fileName}`,
    uploadedAt: new Date()
  };
};

module.exports = {
  generateDocumentReleasePdf,
  removeGeneratedDocument
};
