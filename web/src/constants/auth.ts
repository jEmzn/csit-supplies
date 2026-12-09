import { ROLE_LABEL } from "./status-labels";

export const DEMO_PASSWORD = "demo1234";

export const DEMO_ACCOUNTS = [
  { label: "ผู้เบิก (อ.สมชาย)", email: "requester1@demo.local" },
  { label: "ผู้เบิก (อ.สมหญิง)", email: "requester2@demo.local" },
  { label: ROLE_LABEL.OFFICER, email: "officer@demo.local" },
] as const;

export const AUTH_TEXT = {
  emailRequired: "กรุณากรอกอีเมล",
  passwordRequired: "กรุณากรอกรหัสผ่าน",
  signIn: "เข้าสู่ระบบ",
  description: "ระบบจัดการวัสดุภาควิชา สำหรับผู้เบิกและเจ้าหน้าที่พัสดุ",
  email: "อีเมล",
  password: "รหัสผ่าน",
  demoAccounts: "บัญชีผู้ใช้งานสำหรับทดสอบ",
  demoAccountsHeading: `บัญชีผู้ใช้งานสำหรับทดสอบ (รหัสผ่าน ${DEMO_PASSWORD})`,
} as const;
