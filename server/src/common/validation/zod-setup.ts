import { z } from 'zod';

/**
 * Global Thai error messages for zod. Schema-specific messages (passed inline)
 * take precedence over these defaults.
 */
let configured = false;
export function configureZod(): void {
  if (configured) return;
  configured = true;
  z.config({
    customError: (iss) => {
      switch (iss.code) {
        case 'invalid_type':
          if (iss.input === undefined || iss.input === null) return 'กรุณากรอกข้อมูล';
          if (iss.expected === 'int') return 'ต้องเป็นจำนวนเต็ม';
          if (iss.expected === 'number') return 'ต้องเป็นตัวเลข';
          if (iss.expected === 'string') return 'ต้องเป็นข้อความ';
          if (iss.expected === 'array') return 'ต้องเป็นรายการ (array)';
          if (iss.expected === 'object') return 'รูปแบบข้อมูลไม่ถูกต้อง';
          return 'รูปแบบข้อมูลไม่ถูกต้อง';
        case 'too_small':
          if (iss.origin === 'string') return 'กรุณากรอกข้อมูล';
          if (iss.origin === 'array') return `ต้องมีอย่างน้อย ${String(iss.minimum)} รายการ`;
          return `ต้องมีค่าอย่างน้อย ${String(iss.minimum)}`;
        case 'too_big':
          if (iss.origin === 'string') return `ความยาวต้องไม่เกิน ${String(iss.maximum)} ตัวอักษร`;
          if (iss.origin === 'array') return `มีได้ไม่เกิน ${String(iss.maximum)} รายการ`;
          return `ต้องมีค่าไม่เกิน ${String(iss.maximum)}`;
        case 'invalid_value':
          return `ค่าที่ใช้ได้: ${iss.values.map(String).join(', ')}`;
        case 'invalid_format':
          return 'รูปแบบข้อมูลไม่ถูกต้อง';
        default:
          return 'ข้อมูลไม่ถูกต้อง';
      }
    },
  });
}

configureZod();
