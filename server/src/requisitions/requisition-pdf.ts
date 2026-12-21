import { join } from 'node:path';
import pdfMake from 'pdfmake';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { RequisitionDocumentSignatures } from '@prisma/client';
import type { RequisitionDto } from './requisition.mapper';

const regular = join(__dirname, '../../assets/fonts/Sarabun-Regular.ttf');
const bold = join(__dirname, '../../assets/fonts/Sarabun-Bold.ttf');
pdfMake.setFonts({ Sarabun: { normal: regular, bold } });
pdfMake.setLocalAccessPolicy((path) => path === regular || path === bold);
pdfMake.setUrlAccessPolicy(() => false);

const thaiDate = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});
const department = 'ภาควิชาวิทยาการคอมพิวเตอร์และเทคโนโลยีสารสนเทศ';

export function signatureDataUrl(image: Uint8Array): string {
  return `data:image/png;base64,${Buffer.from(image).toString('base64')}`;
}

function signature(role: string, name: string, image?: Uint8Array): Content {
  const signingWidth = 112;
  const signingHeight = 19;
  const signatureImage: Content[] = image
    ? [
        {
          image: signatureDataUrl(image),
          alignment: 'center',
          fit: [signingWidth, signingHeight],
          relativePosition: { x: 0, y: 0 },
        },
      ]
    : [];
  return {
    fontSize: 10.5,
    margin: [0, 14, 0, 5],
    columns: [
      { text: '', width: '*' },
      { text: 'ลายเซ็น', width: 'auto', margin: [0, 9, 6, 0] },
      {
        width: signingWidth,
        stack: [
          ...signatureImage,
          {
            canvas: [
              {
                type: 'line',
                x1: 0,
                y1: signingHeight,
                x2: signingWidth,
                y2: signingHeight,
                lineWidth: 0.5,
                dash: { length: 1, space: 1.5 },
              },
            ],
          },
          { text: `(${name})`, alignment: 'center', margin: [0, 2, 0, 0] },
        ],
      },
      { text: role, width: 148, margin: [7, 9, 0, 0] },
    ],
  };
}

export async function renderRequisitionPdf(
  requisition: RequisitionDto,
  preparedAt: Date,
  signatures: RequisitionDocumentSignatures,
  requesterSignature?: Uint8Array,
): Promise<Buffer> {
  const official = requisition.type === 'OFFICIAL';
  const locationLabel = official
    ? 'งานราชการที่จะใช้'
    : requisition.room
      ? 'สถานที่ใช้งาน'
      : 'สถานที่จัดกิจกรรม';
  const definition: TDocumentDefinitions = {
    info: { title: `ใบเบิกวัสดุ ${requisition.number}` },
    pageSize: 'A4',
    pageMargins: [44, 44, 44, 44],
    defaultStyle: { font: 'Sarabun', fontSize: 13, lineHeight: 1.15, color: '#111111' },
    styles: {
      documentTitle: { fontSize: 19, bold: true, margin: [0, 0, 0, 6] },
      organization: { fontSize: 12 },
      itemReference: { fontSize: 10, color: '#454545' },
    },
    footer: (page, total) => ({
      text: `หน้า ${page} / ${total}`,
      alignment: 'right',
      fontSize: 10,
      color: '#454545',
      margin: [44, 8, 44, 0],
    }),
    content: [
      {
        alignment: 'center',
        margin: [0, 0, 0, 20],
        stack: [
          { text: 'ใบเบิกวัสดุ', style: 'documentTitle' },
          { text: department, style: 'organization' },
          { text: 'คณะวิทยาศาสตร์ มหาวิทยาลัยนเรศวร', style: 'organization' },
        ],
      },
      {
        columns: [
          { text: [{ text: 'เลขที่ใบเบิก  ', bold: true }, requisition.number] },
          {
            text: [{ text: 'หมายเลข IS  ', bold: true }, '................................'],
            width: 'auto',
          },
        ],
        margin: [0, 0, 0, 8],
      },
      {
        text: [{ text: 'ชื่อผู้เบิก  ', bold: true }, requisition.requester.name],
        margin: [0, 0, 0, 5],
      },
      {
        text: [{ text: 'วันที่จัดเตรียมเสร็จสิ้น  ', bold: true }, thaiDate.format(preparedAt)],
        margin: [0, 0, 0, 5],
      },
      {
        text: [
          { text: 'ประเภทการเบิก  ', bold: true },
          official ? 'ใช้ในราชการ' : 'ใช้ในสถานที่และกิจกรรม',
        ],
        margin: [0, 0, 0, 5],
      },
      {
        text: [{ text: `${locationLabel}  `, bold: true }, requisition.location],
        margin: [0, 0, 0, 5],
      },
      ...(requisition.purpose
        ? [{ text: [{ text: 'วัตถุประสงค์  ', bold: true }, requisition.purpose] }]
        : []),
      {
        text: 'รายการวัสดุ',
        bold: true,
        fontSize: 12,
        margin: [0, 10, 0, 4],
      },
      {
        fontSize: 11,
        ol: requisition.items.map<Content>((item) => {
          const reference = [item.materialCode, item.model].filter(Boolean).join(' · ');
          return {
            columns: [
              {
                width: '*',
                text: [
                  item.materialName,
                  { text: reference ? ` (${reference})` : '', style: 'itemReference' },
                ],
              },
              {
                width: 64,
                text: String(item.requestedQty),
                alignment: 'right',
              },
              { width: 48, text: item.unit },
            ],
            columnGap: 8,
            margin: [0, 0, 0, 3],
            unbreakable: true,
          };
        }),
      },
      {
        margin: [0, 10, 0, 0],
        unbreakable: true,
        stack: [
          signature('ผู้เบิกวัสดุ', requisition.requester.name, requesterSignature),
          signature('เจ้าหน้าที่พัสดุ', signatures.officerName, signatures.officerSignatureImage),
          signature(
            'ผู้อนุมัติ (หัวหน้าภาควิชาคอมฯ)',
            signatures.approverName,
            signatures.approverSignatureImage,
          ),
        ],
      },
    ],
  };
  return pdfMake.createPdf(definition).getBuffer();
}
