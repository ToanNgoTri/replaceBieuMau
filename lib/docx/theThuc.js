/**
 * CHUẨN HOÁ THỂ THỨC theo Phụ lục I Nghị định 30/2020/NĐ-CP
 * ("Thể thức, kỹ thuật trình bày văn bản hành chính").
 *
 * Chạy sau bước điền ô, cho MỌI biểu mẫu, nên mẫu mới thêm vào thư mục cũng tự
 * được trình bày đúng chuẩn mà không phải khai báo gì thêm.
 *
 * Nguyên tắc giống engine điền ô:
 *   - KHÔNG đổi chữ (trừ gạch nối trong Tiêu ngữ), chỉ chỉnh định dạng.
 *   - Cỡ chữ được KẸP vào khoảng cho phép: 13pt mà chuẩn là 13–14 thì giữ nguyên,
 *     chỉ chỉnh khi lệch ra ngoài khoảng. Mẫu gốc đã đúng thì không bị đụng.
 *   - Dãy dấu chấm giữ nguyên cỡ: người soạn mẫu cố tình gõ nhỏ cho vừa dòng,
 *     phóng to lên là vỡ dòng.
 *   - Nhận diện thành phần bằng nội dung chữ, không theo vị trí cố định.
 *
 * Văn bản không có Quốc hiệu (bìa hồ sơ, sổ theo dõi) không phải văn bản hành
 * chính → chỉ chuẩn phông chữ, không đụng gì khác.
 */

import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import {
  buildTextMap,
  listParagraphs,
  childByTag,
  nodeText,
  setNodeText,
  upsertRunProp,
  setFontSize,
  setBold,
} from './text.js';

// ─── Quy định của Phụ lục I (cỡ chữ tính bằng nửa point như OOXML) ──────────
const pt = (n) => n * 2;
const mm = (n) => Math.round((n * 1440) / 25.4); // milimét → twip

/** Mục II.4 — lề trang A4 dọc. */
const LE = {
  top: [mm(20), mm(25)],
  bottom: [mm(20), mm(25)],
  left: [mm(30), mm(35)],
  right: [mm(15), mm(20)],
};
const A4 = { w: 11906, h: 16838 };
const PHONG = 'Times New Roman';

/**
 * Từng thành phần thể thức: khoảng cỡ chữ, đậm, nghiêng.
 * `null` nghĩa là không quy định → giữ như mẫu.
 */
export const QUY_DINH = {
  quocHieu: { ten: 'Quốc hiệu', co: [12, 13], dam: true, nghieng: false },
  tieuNgu: { ten: 'Tiêu ngữ', co: [13, 14], dam: true, nghieng: false },
  tenCoQuan: { ten: 'Tên cơ quan ban hành', co: [12, 13], dam: null, nghieng: false },
  soKyHieu: { ten: 'Số, ký hiệu', co: [13, 13], dam: false, nghieng: false },
  vv: { ten: 'Trích yếu công văn (V/v)', co: [12, 13], dam: false, nghieng: false },
  diaDanh: { ten: 'Địa danh, thời gian', co: [13, 14], dam: false, nghieng: true },
  tenLoai: { ten: 'Tên loại văn bản', co: [13, 14], dam: true, nghieng: false },
  trichYeu: { ten: 'Trích yếu', co: [13, 14], dam: true, nghieng: false },
  phuDe: { ten: 'Dòng phụ dưới trích yếu', co: [13, 14], dam: null, nghieng: null },
  kinhGui: { ten: 'Kính gửi', co: [13, 14], dam: null, nghieng: false },
  tieuDeNoiDung: { ten: 'Dòng in hoa trong nội dung', co: [13, 14], dam: true, nghieng: false },
  noiDung: { ten: 'Nội dung', co: [13, 14], dam: null, nghieng: null },
  noiNhan: { ten: '"Nơi nhận:"', co: [12, 12], dam: true, nghieng: true },
  dsNoiNhan: { ten: 'Danh sách nơi nhận', co: [11, 11], dam: false, nghieng: false },
  chucVuKy: { ten: 'Quyền hạn, chức vụ người ký', co: [13, 14], dam: true, nghieng: false },
};

/** Tên loại văn bản (Điều 7 NĐ 30) + các loại biểu mẫu ngành Công an hay dùng. */
const TEN_LOAI = new RegExp(
  '^(?:' +
    [
      'NGHỊ QUYẾT', 'QUYẾT ĐỊNH', 'CHỈ THỊ', 'QUY CHẾ', 'QUY ĐỊNH', 'THÔNG CÁO',
      'THÔNG BÁO', 'HƯỚNG DẪN', 'CHƯƠNG TRÌNH', 'KẾ HOẠCH', 'PHƯƠNG ÁN', 'ĐỀ ÁN',
      'DỰ ÁN', 'BÁO CÁO', 'BIÊN BẢN', 'TỜ TRÌNH', 'HỢP ĐỒNG', 'CÔNG ĐIỆN',
      'BẢN GHI NHỚ', 'BẢN THỎA THUẬN', 'BẢN THOẢ THUẬN', 'GIẤY', 'PHIẾU', 'THƯ CÔNG',
      'DANH SÁCH', 'LỆNH', 'BẢN CAM KẾT', 'BẢN KHAI', 'BẢN TƯỜNG TRÌNH', 'TỜ KHAI',
      'ĐƠN', 'THÔNG TRI', 'BẢN TỰ KIỂM ĐIỂM', 'BẢN NHẬN XÉT', 'GIẤY MỜI',
    ].join('|') +
    ')(?:\\s|$)',
  'u',
);

const QUOC_HIEU = /^CỘNG\s*H(?:ÒA|OÀ)\s*XÃ\s*HỘI\s*CHỦ\s*NGHĨA\s*VIỆT\s*NAM$/u;
const TIEU_NGU = /^Độc\s*lập\s*[-–—]\s*Tự\s*do\s*[-–—]\s*Hạnh\s*phúc$/u;
const SO = /^Số\s*:/u;
const VV = /^V\/v\b/u;
const DIA_DANH = /,\s*ngày\b.*tháng.*năm/u;
const KINH_GUI = /^Kính\s*gửi\s*:?/u;
const NOI_NHAN = /^Nơi\s*nhận\s*:/u;
// \b của JS chỉ hiểu chữ ASCII, nên sau "ký" phải dùng lookahead \p{L}.
const GHI_KY = /^\(.*\bk[ýí](?!\p{L}).*\)$/iu; // "(Ký, ghi rõ họ tên)", "(ký, đóng dấu)"
const HET_NOI_DUNG = /^\*?\s*(?:Hướng\s*dẫn\s*sử\s*dụng|Ghi\s*chú\s*:?$)/iu;

/** Run chỉ gồm dấu chấm / khoảng trắng — vùng điền của biểu mẫu, giữ nguyên cỡ. */
const LA_VUNG_CHAM = /^[\s.…_·]*$/u;
/** Đoạn có dãy chấm điền tay — dòng biểu mẫu, không lùi đầu dòng. */
const CO_VUNG_CHAM = /[.…_]{5,}/u;

const gon = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
const laInHoa = (s) => {
  const chu = s.replace(/\{[^}]*\}/g, '').replace(/[^\p{L}]/gu, '');
  return chu.length >= 2 && chu === chu.toUpperCase();
};
const tat = (v) => v === '0' || v === 'false' || v === 'off';

/**
 * Áp thể thức lên document.xml đã parse.
 *
 * @param {Document} doc   DOM của word/document.xml (đã điền ô)
 * @param {PizZip} zip     để đọc styles.xml và thêm header số trang
 * @param {object} opt     { trang, thanhPhan, doan } — bật/tắt từng nhóm
 * @returns {{ changed: boolean, thayDoi: string[], loai: string|null }}
 */
export function apDungTheThuc(doc, zip, opt = {}) {
  const { trang = true, thanhPhan = true, doan = true, dryRun = false } = opt;
  const thayDoi = new Map(); // nhãn → số lần, để báo cáo gọn
  const ghi = (nhan) => thayDoi.set(nhan, (thayDoi.get(nhan) ?? 0) + 1);
  const st = docStyles(zip, dryRun, ghi);

  phongChu(doc, ghi);

  // ── Phân loại đoạn ─────────────────────────────────────────────────────────
  const ds = listParagraphs(doc)
    .filter((p) => !trongTextbox(p))
    .map((p) => {
      const map = buildTextMap(p);
      return { p, map, text: gon(map.text), cell: oBang(p) };
    });

  const iQH = ds.findIndex((d) => QUOC_HIEU.test(d.text));
  if (iQH < 0) {
    return ketQua(thayDoi, null); // không phải văn bản hành chính
  }

  const iTL = ds.findIndex(
    (d, i) => i > iQH && d.text.length <= 80 && laInHoa(d.text) && TEN_LOAI.test(d.text) && !d.text.endsWith(':'),
  );
  const loai = iTL >= 0 ? ds[iTL].text : null;
  const vai = new Array(ds.length).fill(null);

  // Khối tiêu đề: trước tên loại (hoặc vài đoạn quanh Quốc hiệu nếu không có).
  const hetTieuDe = iTL >= 0 ? iTL : Math.min(ds.length, iQH + 6);
  for (let i = 0; i < hetTieuDe; i++) {
    const t = ds[i].text;
    if (!t) continue;
    if (QUOC_HIEU.test(t)) vai[i] = 'quocHieu';
    else if (TIEU_NGU.test(t)) vai[i] = 'tieuNgu';
    else if (SO.test(t)) vai[i] = 'soKyHieu';
    else if (VV.test(t)) vai[i] = 'vv';
    else if (DIA_DANH.test(t)) vai[i] = 'diaDanh';
    else if (KINH_GUI.test(t)) vai[i] = 'kinhGui';
    else if (laInHoa(t) && ds[i].cell) vai[i] = 'tenCoQuan';
  }

  // Tên loại + trích yếu: các dòng liền sau, tới dòng trống.
  let hetTrichYeu = iTL;
  if (iTL >= 0) {
    vai[iTL] = 'tenLoai';
    for (let i = iTL + 1, n = 0; i < ds.length && n < 3; i++, n++) {
      const t = ds[i].text;
      if (!t || KINH_GUI.test(t) || /^(Căn cứ|Hôm nay)/u.test(t)) break;
      vai[i] = t.startsWith('(') ? 'phuDe' : 'trichYeu';
      hetTrichYeu = i;
    }
  }

  // Chỗ ký: dòng in hoa ngay trên "(Ký, ...)" trong cùng ô, gom ngược lên.
  const batDau = Math.max(iQH, hetTrichYeu) + 1;
  let iKyDau = ds.length;
  for (let i = batDau; i < ds.length; i++) {
    if (!GHI_KY.test(ds[i].text)) continue;
    let j = i - 1;
    while (j >= batDau && !ds[j].text && ds[j].cell === ds[i].cell) j--;
    while (j >= batDau && ds[j].cell === ds[i].cell && ds[j].text && laInHoa(ds[j].text)) {
      vai[j] = 'chucVuKy';
      iKyDau = Math.min(iKyDau, j);
      j--;
    }
  }

  // Nơi nhận + danh sách gạch đầu dòng ngay sau.
  let iNoiNhan = ds.length;
  for (let i = batDau; i < ds.length; i++) {
    if (!NOI_NHAN.test(ds[i].text)) continue;
    vai[i] = 'noiNhan';
    iNoiNhan = Math.min(iNoiNhan, i);
    for (let j = i + 1; j < ds.length && ds[j].cell === ds[i].cell; j++) {
      if (/^[-–+]/u.test(ds[j].text)) vai[j] = 'dsNoiNhan';
      else if (ds[j].text) break;
    }
  }

  // Nội dung: ngoài bảng, sau trích yếu, trước chỗ ký / nơi nhận / hướng dẫn.
  const hetNoiDung = Math.min(iKyDau, iNoiNhan);
  const laNoiDung = new Array(ds.length).fill(false);
  for (let i = batDau; i < hetNoiDung; i++) {
    const t = ds[i].text;
    if (HET_NOI_DUNG.test(t)) break;
    if (!t || ds[i].cell || vai[i]) continue;
    if (KINH_GUI.test(t)) vai[i] = 'kinhGui';
    else if (laInHoa(t) && t.length <= 120) vai[i] = 'tieuDeNoiDung';
    else vai[i] = 'noiDung';
    laNoiDung[i] = true;
  }

  // ── Áp định dạng ───────────────────────────────────────────────────────────
  if (thanhPhan) {
    ds.forEach((d, i) => {
      if (vai[i]) apThanhPhan(d, QUY_DINH[vai[i]], st, ghi);
      if (vai[i] === 'tieuNgu') suaGachNoi(d, ghi);
    });
  }
  if (doan) {
    ds.forEach((d, i) => {
      if (laNoiDung[i]) dinhDangDoan(d, vai[i], ghi);
    });
  }
  if (trang) {
    trangGiay(doc, ghi);
    if (iTL >= 0) soTrang(doc, zip, dryRun, ghi);
  }

  return ketQua(thayDoi, loai);
}

function ketQua(thayDoi, loai) {
  const ds = [...thayDoi.entries()].map(([k, n]) => (n > 1 ? `${k} (${n} chỗ)` : k));
  return { changed: ds.length > 0, thayDoi: ds, loai };
}

// ─── Thành phần ──────────────────────────────────────────────────────────────

/** Các <w:r> chứa chữ thật của đoạn (bỏ vùng chấm, bỏ run trong textbox). */
function runChu(map) {
  const out = [];
  for (const n of map.nodes) {
    const r = n.el.parentNode;
    if (!r || r.nodeName !== 'w:r' || out.includes(r)) continue;
    if (LA_VUNG_CHAM.test(nodeText(n.el))) continue;
    out.push(r);
  }
  return out;
}

function apThanhPhan(d, qd, st, ghi) {
  const [min, max] = qd.co.map(pt);
  for (const r of runChu(d.map)) {
    const co = coHieuLuc(r, d.p, st);
    const dich = Math.min(max, Math.max(min, co));
    if (dich !== co) {
      setFontSize(r, dich);
      ghi(`${qd.ten}: cỡ ${co / 2} → ${dich / 2}pt`);
    }
    if (qd.dam !== null && batHieuLuc(r, d.p, st, 'w:b') !== qd.dam) {
      setBold(r, qd.dam);
      ghi(`${qd.ten}: ${qd.dam ? 'in đậm' : 'bỏ đậm'}`);
    }
    if (qd.nghieng !== null && batHieuLuc(r, d.p, st, 'w:i') !== qd.nghieng) {
      const attrs = qd.nghieng ? {} : { 'w:val': '0' };
      upsertRunProp(r, 'w:i', attrs);
      upsertRunProp(r, 'w:iCs', attrs);
      ghi(`${qd.ten}: ${qd.nghieng ? 'in nghiêng' : 'bỏ nghiêng'}`);
    }
  }
}

/** Tiêu ngữ: các cụm nối bằng gạch nối "-" có cách chữ hai bên. */
function suaGachNoi(d, ghi) {
  for (const n of d.map.nodes) {
    const cu = nodeText(n.el);
    const moi = cu.replace(/\s*[–—]\s*/g, ' - ');
    if (moi !== cu) {
      setNodeText(n.el, moi);
      ghi('Tiêu ngữ: gạch ngang dài → gạch nối "-"');
    }
  }
}

/**
 * Đoạn nội dung: khoảng cách đoạn tối thiểu 6pt, giãn dòng từ dòng đơn tới
 * 1,5 dòng, lùi đầu dòng 1cm. Không lùi dòng biểu mẫu có dãy chấm (dãy chấm đã
 * đo vừa khít bề ngang, lùi vào là rớt xuống dòng) và dòng in hoa canh giữa.
 */
function dinhDangDoan(d, vai, ghi) {
  const doc = d.p.ownerDocument;
  const pPr = layPPr(d.p);

  let sp = childByTag(pPr, 'w:spacing');
  if (!sp) {
    sp = doc.createElement('w:spacing');
    chenPPr(pPr, sp);
  }
  const truoc = Number(sp.getAttribute('w:before') || 0);
  const sau = Number(sp.getAttribute('w:after') || 0);
  if (truoc + sau < 120 && !sp.getAttribute('w:beforeAutospacing')) {
    sp.setAttribute('w:after', String(120 - truoc));
    ghi('Nội dung: khoảng cách đoạn → tối thiểu 6pt');
  }
  const rule = sp.getAttribute('w:lineRule') || 'auto';
  const line = Number(sp.getAttribute('w:line') || 240);
  if (rule === 'auto' && (line < 240 || line > 360)) {
    sp.setAttribute('w:line', String(Math.min(360, Math.max(240, line))));
    sp.setAttribute('w:lineRule', 'auto');
    ghi('Nội dung: giãn dòng → trong khoảng 1–1,5 dòng');
  } else if (rule !== 'auto' && line < 300) {
    sp.setAttribute('w:line', '300');
    ghi('Nội dung: giãn dòng cố định → tối thiểu 15pt');
  }

  if (vai !== 'noiDung' || !laVanXuoi(d)) return;
  const jc = childByTag(pPr, 'w:jc')?.getAttribute('w:val');
  if (jc === 'center' || jc === 'right') return;
  let ind = childByTag(pPr, 'w:ind');
  const daLui = ind && ['w:firstLine', 'w:hanging', 'w:left', 'w:start'].some((a) => Number(ind.getAttribute(a) || 0) > 0);
  if (daLui) return;
  if (!ind) {
    ind = doc.createElement('w:ind');
    chenPPr(pPr, ind);
  }
  ind.setAttribute('w:firstLine', '567'); // 1cm
  ghi('Nội dung: lùi đầu dòng 1cm');
}

/**
 * Đoạn văn xuôi thật sự — mới được lùi đầu dòng. Dòng trường biểu mẫu thì không:
 *   - còn dãy chấm, hoặc đã điền token {HOTEN} (dãy chấm cũ đo vừa khít dòng)
 *   - có tab (thường là tab dẫn chấm thay cho dãy chấm gõ tay)
 *   - mở đầu bằng nhãn "Họ tên:", "Nơi cư trú:", "Con ông:"…
 *   - quá ngắn để là một câu văn
 * Lùi các dòng này làm cột nhãn của khối trường lệch nhau.
 */
function laVanXuoi(d) {
  const t = d.text;
  if (CO_VUNG_CHAM.test(t) || t.includes('{')) return false;
  if (d.p.getElementsByTagName('w:tab').length) return false;
  if (/^[^.:;]{1,40}:/u.test(t) && !/^(Căn cứ|Theo|Xét)/u.test(t)) return false;
  return t.length >= 50;
}

// ─── Trang giấy ──────────────────────────────────────────────────────────────

function trangGiay(doc, ghi) {
  const ds = doc.getElementsByTagName('w:sectPr');
  for (let i = 0; i < ds.length; i++) {
    const sect = ds[i];
    const sz = childByTag(sect, 'w:pgSz');
    const ngang = sz && (sz.getAttribute('w:orient') === 'landscape' || Number(sz.getAttribute('w:w')) > Number(sz.getAttribute('w:h')));
    if (sz) {
      const [w, h] = ngang ? [A4.h, A4.w] : [A4.w, A4.h];
      if (Math.abs(Number(sz.getAttribute('w:w')) - w) > 30 || Math.abs(Number(sz.getAttribute('w:h')) - h) > 30) {
        sz.setAttribute('w:w', String(w));
        sz.setAttribute('w:h', String(h));
        ghi('Khổ giấy → A4');
      }
    }
    // Phụ lục I quy định lề cho trang dọc; trang ngang (bảng, danh sách) giữ nguyên.
    const mar = childByTag(sect, 'w:pgMar');
    if (!mar || ngang) continue;
    const TEN = { top: 'trên', bottom: 'dưới', left: 'trái', right: 'phải' };
    for (const [k, [lo, hi]] of Object.entries(LE)) {
      const v = Number(mar.getAttribute('w:' + k) || 0);
      const dich = Math.min(hi, Math.max(lo, v));
      if (dich !== v) {
        mar.setAttribute('w:' + k, String(dich));
        ghi(`Lề ${TEN[k]}: ${Math.round((v * 25.4) / 1440)} → ${Math.round((dich * 25.4) / 1440)}mm`);
      }
    }
  }
}

const NS_W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const REL_HEADER = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header';
const CT_HEADER = 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml';

const DOAN_SO_TRANG =
  '<w:p><w:pPr><w:jc w:val="center"/></w:pPr>' +
  `<w:r><w:rPr><w:rFonts w:ascii="${PHONG}" w:hAnsi="${PHONG}" w:cs="${PHONG}"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
  `<w:r><w:rPr><w:rFonts w:ascii="${PHONG}" w:hAnsi="${PHONG}" w:cs="${PHONG}"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>` +
  `<w:r><w:rPr><w:rFonts w:ascii="${PHONG}" w:hAnsi="${PHONG}" w:cs="${PHONG}"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
  `<w:r><w:rPr><w:rFonts w:ascii="${PHONG}" w:hAnsi="${PHONG}" w:cs="${PHONG}"/><w:noProof/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:t>2</w:t></w:r>` +
  `<w:r><w:rPr><w:rFonts w:ascii="${PHONG}" w:hAnsi="${PHONG}" w:cs="${PHONG}"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p>`;

/**
 * Số trang: cỡ 13–14, đứng, giữa lề trên, không hiện ở trang đầu.
 * Mẫu đã có header chứa trường PAGE thì giữ nguyên.
 */
function soTrang(doc, zip, dryRun, ghi) {
  const sects = doc.getElementsByTagName('w:sectPr');
  if (!sects.length) return;
  const rels = zip.file('word/_rels/document.xml.rels')?.asText();
  if (!rels) return;

  const dich = (rid) => rels.match(new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${rid}"`));
  const coPage = (rid) => {
    const m = dich(rid);
    const ten = m && 'word/' + (m[1] ?? m[2]).replace(/^\/?word\//, '');
    return !!(ten && /\bPAGE\b/.test(zip.file(ten)?.asText() ?? ''));
  };

  const dau = sects[0];
  const refs = [];
  for (let n = dau.firstChild; n; n = n.nextSibling) {
    if (n.nodeName === 'w:headerReference') refs.push(n);
  }
  if (refs.some((r) => coPage(r.getAttribute('r:id')))) return;

  const macDinh = refs.find((r) => r.getAttribute('w:type') === 'default');
  if (macDinh) {
    // Header mặc định có sẵn nhưng thiếu số trang → thêm một đoạn PAGE vào cuối.
    const m = dich(macDinh.getAttribute('r:id'));
    const ten = m && 'word/' + (m[1] ?? m[2]).replace(/^\/?word\//, '');
    const xml = ten && zip.file(ten)?.asText();
    if (!xml) return;
    if (!dryRun) zip.file(ten, xml.replace(/<\/w:hdr>\s*$/, DOAN_SO_TRANG + '</w:hdr>'));
  } else {
    const ten = 'headerSoTrang.xml';
    let id = 'rIdSoTrang';
    while (rels.includes(`Id="${id}"`)) id += 'X';
    if (!dryRun) {
      zip.file(
        'word/' + ten,
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="${NS_W}" xmlns:r="${NS_R}">${DOAN_SO_TRANG}</w:hdr>`,
      );
      zip.file(
        'word/_rels/document.xml.rels',
        rels.replace(/<\/Relationships>\s*$/, `<Relationship Id="${id}" Type="${REL_HEADER}" Target="${ten}"/></Relationships>`),
      );
      const ct = zip.file('[Content_Types].xml').asText();
      if (!ct.includes(`/word/${ten}`)) {
        zip.file(
          '[Content_Types].xml',
          ct.replace(/<\/Types>\s*$/, `<Override PartName="/word/${ten}" ContentType="${CT_HEADER}"/></Types>`),
        );
      }
    }
    const ref = doc.createElementNS(NS_W, 'w:headerReference');
    ref.setAttribute('w:type', 'default');
    ref.setAttributeNS(NS_R, 'r:id', id);
    dau.insertBefore(ref, dau.firstChild); // headerReference đứng đầu sectPr
  }

  if (!childByTag(dau, 'w:titlePg')) {
    // Thứ tự lược đồ: titlePg đứng trước textDirection / bidi / rtlGutter / docGrid…
    const SAU = ['w:textDirection', 'w:bidi', 'w:rtlGutter', 'w:docGrid', 'w:printerSettings', 'w:sectPrChange'];
    let truoc = null;
    for (let n = dau.firstChild; n; n = n.nextSibling) {
      if (SAU.includes(n.nodeName)) { truoc = n; break; }
    }
    dau.insertBefore(doc.createElementNS(NS_W, 'w:titlePg'), truoc);
  }
  ghi('Thêm số trang giữa lề trên (ẩn ở trang đầu)');
}

// ─── Phông chữ ───────────────────────────────────────────────────────────────

/** Phông TCVN3 / VNI: chữ được mã hoá theo phông, đổi phông là ra chữ rác. */
const PHONG_CU = /^(?:\.Vn|VNI[-\s]|Symbol|Wingdings|Webdings)/i;

function chuanPhong(el, ghi) {
  let doi = false;
  for (const a of ['w:asciiTheme', 'w:hAnsiTheme', 'w:cstheme']) {
    if (el.getAttribute(a)) {
      el.removeAttribute(a);
      doi = true;
    }
  }
  for (const a of ['w:ascii', 'w:hAnsi', 'w:cs']) {
    const v = el.getAttribute(a);
    if (v && PHONG_CU.test(v)) return; // giữ nguyên cả thẻ, tránh lệch phông giữa các bộ ký tự
    if (v === PHONG) continue;
    if (v || doi) {
      el.setAttribute(a, PHONG);
      doi = true;
    }
  }
  if (doi) ghi(`Phông chữ → ${PHONG}`);
}

function phongChu(doc, ghi) {
  const ds = doc.getElementsByTagName('w:rFonts');
  for (let i = 0; i < ds.length; i++) chuanPhong(ds[i], ghi);
}

// ─── Đọc style để biết định dạng HIỆU LỰC của run ────────────────────────────

/**
 * Định dạng một run nhận được là tầng chồng: run → style ký tự → style đoạn
 * (theo chuỗi basedOn) → docDefaults. Phải lần đủ thì mới biết "13pt hay 14pt"
 * để quyết định có cần chỉnh không.
 */
function docStyles(zip, dryRun, ghi) {
  const ten = 'word/styles.xml';
  const xml = zip.file(ten)?.asText();
  const st = { byId: new Map(), macDinhDoan: null, goc: { sz: null, b: null, i: null } };
  if (!xml) return st;

  const sdoc = new DOMParser().parseFromString(xml, 'text/xml');
  const rPrCua = (el) => {
    const rPr = el && childByTag(el, 'w:rPr');
    if (!rPr) return { sz: null, b: null, i: null };
    const sz = childByTag(rPr, 'w:sz');
    const b = childByTag(rPr, 'w:b');
    const i = childByTag(rPr, 'w:i');
    return {
      sz: sz ? Number(sz.getAttribute('w:val')) : null,
      b: b ? !tat(b.getAttribute('w:val')) : null,
      i: i ? !tat(i.getAttribute('w:val')) : null,
    };
  };
  const dd = sdoc.getElementsByTagName('w:rPrDefault')[0];
  st.goc = rPrCua(dd);

  const styles = sdoc.getElementsByTagName('w:style');
  for (let k = 0; k < styles.length; k++) {
    const s = styles[k];
    const id = s.getAttribute('w:styleId');
    const based = childByTag(s, 'w:basedOn')?.getAttribute('w:val') ?? null;
    st.byId.set(id, { based, ...rPrCua(s) });
    if (s.getAttribute('w:type') === 'paragraph' && s.getAttribute('w:default') === '1') st.macDinhDoan = id;
  }

  // Chuẩn phông trong styles.xml luôn (style Normal hay để Calibri / Arial).
  let doi = false;
  const fonts = sdoc.getElementsByTagName('w:rFonts');
  for (let k = 0; k < fonts.length; k++) {
    chuanPhong(fonts[k], (n) => { doi = true; ghi(n); });
  }
  if (doi && !dryRun) {
    zip.file(ten, new XMLSerializer().serializeToString(sdoc));
  }
  return st;
}

function theoChuoiStyle(st, id, key) {
  for (let n = 0; id && n < 20; n++) {
    const s = st.byId.get(id);
    if (!s) break;
    if (s[key] != null) return s[key];
    id = s.based;
  }
  return null;
}

function layTuRun(run, key) {
  const rPr = childByTag(run, 'w:rPr');
  if (!rPr) return null;
  const tag = { sz: 'w:sz', b: 'w:b', i: 'w:i' }[key];
  const el = childByTag(rPr, tag);
  if (!el) return null;
  return key === 'sz' ? Number(el.getAttribute('w:val')) : !tat(el.getAttribute('w:val'));
}

function hieuLuc(run, p, st, key) {
  const tuRun = layTuRun(run, key);
  if (tuRun != null) return tuRun;
  const rStyle = childByTag(childByTag(run, 'w:rPr') ?? run, 'w:rStyle')?.getAttribute('w:val');
  const tuKyTu = rStyle && theoChuoiStyle(st, rStyle, key);
  if (tuKyTu != null) return tuKyTu;
  const pStyle = childByTag(childByTag(p, 'w:pPr') ?? p, 'w:pStyle')?.getAttribute('w:val') ?? st.macDinhDoan;
  const tuDoan = theoChuoiStyle(st, pStyle, key);
  if (tuDoan != null) return tuDoan;
  return st.goc[key];
}

function coHieuLuc(run, p, st) {
  return hieuLuc(run, p, st, 'sz') ?? 20; // Word mặc định 10pt
}

function batHieuLuc(run, p, st, tag) {
  return !!hieuLuc(run, p, st, tag === 'w:b' ? 'b' : 'i');
}

// ─── Tiện ích DOM ────────────────────────────────────────────────────────────

function trongTextbox(p) {
  for (let n = p.parentNode; n; n = n.parentNode) {
    if (n.nodeName === 'w:txbxContent' || n.nodeName === 'mc:Fallback') return true;
  }
  return false;
}

/** Ô bảng gần nhất chứa đoạn, null nếu đoạn nằm ngoài bảng. */
function oBang(p) {
  for (let n = p.parentNode; n; n = n.parentNode) {
    if (n.nodeName === 'w:tc') return n;
  }
  return null;
}

function layPPr(p) {
  let pPr = childByTag(p, 'w:pPr');
  if (!pPr) {
    pPr = p.ownerDocument.createElement('w:pPr');
    p.insertBefore(pPr, p.firstChild);
  }
  return pPr;
}

/** Thứ tự thẻ con của <w:pPr> theo lược đồ OOXML. */
const PPR_ORDER = [
  'w:pStyle', 'w:keepNext', 'w:keepLines', 'w:pageBreakBefore', 'w:framePr', 'w:widowControl',
  'w:numPr', 'w:suppressLineNumbers', 'w:pBdr', 'w:shd', 'w:tabs', 'w:suppressAutoHyphens',
  'w:kinsoku', 'w:wordWrap', 'w:overflowPunct', 'w:topLinePunct', 'w:autoSpaceDE', 'w:autoSpaceDN',
  'w:bidi', 'w:adjustRightInd', 'w:snapToGrid', 'w:spacing', 'w:ind', 'w:contextualSpacing',
  'w:mirrorIndents', 'w:suppressOverlap', 'w:jc', 'w:textDirection', 'w:textAlignment',
  'w:textboxTightWrap', 'w:outlineLvl', 'w:divId', 'w:cnfStyle', 'w:rPr', 'w:sectPr', 'w:pPrChange',
];

function chenPPr(pPr, el) {
  const rank = PPR_ORDER.indexOf(el.nodeName);
  let truoc = null;
  for (let n = pPr.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === 1 && PPR_ORDER.indexOf(n.nodeName) > rank) { truoc = n; break; }
  }
  pPr.insertBefore(el, truoc);
}
