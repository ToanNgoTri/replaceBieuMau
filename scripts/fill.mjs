/**
 * Điền hồ sơ đơn vị vào một file hoặc cả thư mục biểu mẫu.
 *
 * Dùng:
 *   node scripts/fill.mjs <nguồn.docx|thư mục> <thư mục đích> [hồ-sơ.json] [--khong-the-thuc]
 *
 * Mặc định chuẩn hoá thể thức theo NĐ 30/2020 (lib/docx/theThuc.js);
 * --khong-the-thuc để giữ nguyên định dạng mẫu gốc.
 */

//npm run fill -- "D:\Code\replaceBieuMau\5. Bieu mau, so THNCĐ" "/Bieu mau" 
import fs from 'node:fs';
import path from 'node:path';
import { fillDocx } from '../lib/docx/fill.js';
import { SAMPLE_PROFILE, validate } from '../lib/profile.js';

const KHONG_THE_THUC = process.argv.includes('--khong-the-thuc');
const [src, outDir, profilePath] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!src || !outDir) {
  console.error('Dùng: node scripts/fill.mjs <nguồn.docx|thư mục> <thư mục đích> [hồ-sơ.json]');
  process.exit(1);
}

const profile = profilePath
  ? JSON.parse(fs.readFileSync(profilePath, 'utf8'))
  : SAMPLE_PROFILE;

const missing = validate(profile);
if (missing.length) {
  console.error('Hồ sơ đơn vị thiếu trường bắt buộc: ' + missing.join(', '));
  process.exit(1);
}

const stat = fs.statSync(src);
const files = stat.isDirectory()
  ? fs.readdirSync(src).filter((f) => f.toLowerCase().endsWith('.docx') && !f.startsWith('~'))
  : [path.basename(src)];
const baseDir = stat.isDirectory() ? src : path.dirname(src);

fs.mkdirSync(outDir, { recursive: true });

let totalHits = 0;
for (const name of files) {
  const result = fillDocx(fs.readFileSync(path.join(baseDir, name)), profile, {
    theThuc: !KHONG_THE_THUC,
  });
  fs.writeFileSync(path.join(outDir, name), result.buffer);
  totalHits += result.hits.length;

  if (files.length === 1) {
    console.log(`\n${name} — điền ${result.hits.length} ô:\n`);
    for (const h of result.hits) {
      console.log(`  [${h.slotId}]`);
      console.log(`     trước: ${h.before}`);
      console.log(`     sau  : ${h.after}\n`);
    }
  } else {
    console.log(`${String(result.hits.length).padStart(3)} ô  ${name}`);
  }
  const tt = result.theThuc;
  if (tt?.thayDoi.length) {
    const pad = files.length === 1 ? '' : '       ';
    console.log(`${pad}thể thức NĐ 30 (${tt.loai ?? 'không phải văn bản hành chính'}):`);
    for (const t of tt.thayDoi) console.log(`${pad}  · ${t}`);
  }
}

console.log(`\nXong: ${files.length} file, ${totalHits} ô đã điền → ${outDir}`);
