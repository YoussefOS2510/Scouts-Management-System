import { getDbPool } from '../src/db';
import { transliterateArabicName, translateAddress } from '../../frontend/src/lib/transliteration';

const RAW_GAWALA_CSV = `الاسم ثلاثي,رقم التليفون,تاريخ الميلاد,رقم الاب او الام,الجامعة ,الكلية,العنوان,اب الاعتراف,ملاحظات
آن چون,1201396777,2007-09-29,1224764371,ain shams,medicine,villa 30 yasmin 6 tagamo3 awal,ابونا دانيال,
كارول بولس,1205176644,2006-11-05,1277995191,ain shams,computer science ,التجمع الأول شارع أبو موسى الاشعرى villa 28,ابونا دانيال,
كرمينا مجدى,1212904717,2007-02-21,1003153245,EUE,Media & communication ,El rehab 106/10/,ابونا دانيال,
مارلى ماجد,1276419593,2007-01-09,1223493604,GUC,Computer Engineering,"grp 79,bldg 3,apart 32,el rehab",ابونا دانيال,
ماريا جمال,1200658093,2007-12-18,1226800572,AUC,Business and Entrepreneurship,"Stella Compound, Mohamed Naguib Axis, Villa 101",ابونا دانيال,
مارينا يوسف,1206009083,2007-04-02,1271015885,GUC,Architecture,"villa 2, group 6 Ali ameen street el rehab",ابونا دانيال,
كارول ايمن,1000103480,8/82007,1005511019,GUC,Architecture ,"Ramblas compound, Mohamed Naguib Axis, Building 4 Apartment 7",ابونا دانيال,
كرمة ايمن,1000103479,2007-08-08,1001991185,GUC,Architecture ,"Ramblas compound, Mohamed Naguib Axis, Building 4 Apartment 7",ابونا دانيال,
مارينا ماجد,1289373810,2007-07-25,1224889455,ERU,Alsun English,التجمع الأول جنوبى عمارة ٩٨ شقة ٥,ابونا تادرس,
ڤيرينا رامز,1205219829,2006-02-19,1275925920,BUC,Clinical Pharmacy,التجمع الخامس -النرجس عمارات-شارع علي حمدي الجمال عماره ٢٧٣,ابونا دانيال,
ميليتا ايمن,1093344885,2006-01-12,1001110660,BUC,Physiotherapy ,Rehab ,ابونا مينا,
مدحت يوحنا,1271862385,2007-03-28,1223939562,AHUC,Physical therapy ,Tgamo3 el awl,ابونا يوسف,
يسي نبيل,1024891012,2006-11-13,1286440949,Egyptian Chinese ,computer science , 582 El banafseg buildings ,ابونا دانيال,
فيلو بهاء,1214447455,2007-07-28,122 9118376,Ain shams,Business ,Compound the garden ,ابونا دانيال,
فيلو وفيق,1276132335,2007-09-27,1223421065,EUE,Cyber Security & Networks,"Compound Elnakhil,New Cairo,Villa 499",ابونا دانيال,
مارتن روبرت,1200058219,2007-04-16,1227901197,ECU,BUSINESS,Dar masr el coronfel,,
كارلوس رأفت,1009793365,2008-03-14,1094561006,Guc,Engineering ,Mountain view hydepark ,ابونا دانيال,
مارتن عماد,1212413344,2007-02-16,1222436361,CIC,Business informatics ,Group 74 building 12 floor 42,ابونا دانيال,
نيكولاس سامح,1275490375,2008-01-01,1271012040,ain shams,computer engineering,م ١٠٠، ع ٧، ش ١١ الرحاب,ابونا دانيال,
يوسف ايهاب,1014760368,2008-03-18,0100 6542188,AUC,Business ,Rehab ,ابونا يوسف,
جورج مجدى,1034449011,2008-01-01,1227700515,العاصمة,Bis,Rehab G13 B7,ابونا يوسف,
كيرلس اشرف,1276509076,2008-04-27,1225875859,جامعه عين شمس ,engineering ,مج 120 ع 15 ش 43,ابونا يوسف,
امير يوسف,012 06009081 ,2008-07-19,1271015888,buc,طب بشري,الرحاب فيلا ٢ مجموعه ٦,ابونا دانيال,
بيتر ايمن,1224784573,2008-12-02,1283444976,Miu,BIS,Rehab G39 B2,ابونا دانيال,
مريم ايهاب,1014055828,2008-03-18,1006542188,AUC,Computer Engineering,"Rehab G1,Villa Group 38, villa 10/2",ابونا يوسف,
جولى سامر,1024161220,2008-05-10,1005161818,AUC,Actuarial science ,فيلا ٢١، شارع محمد المدني، التجمع الاول,أبونا فيلوباتير ,
جوليانا رأفت,1212404490,2007-02-11,1220344414,جامعه القاهره ,كليه إعلام,382البنفسج عمارات ,ابونا دانيال,
جولى فادى,1273059868,2008-11-11,1066696611,eui,bis,el tagmo3 el awl banfsg 8,ابونا دانيال,
ماريا بطرس,1017995454,2007-01-24,1061404284,جمعة عين شمس الاهلية,computer science and AI,الرحاب مجموعة ٩٨ عمارة ١٠ شقة ٤٣,ابونا يوسف,
ماريسيا ميتشو,1277352428,2007-06-27,1281323463,عين شمس ,إعلام,الرحاب مجموعة ١١٨ عمارة ٤ شقة ٣٢,ابونا يوسف,
مريم نيكول,1005173316,2008-04-24,1009680803,MIU,Business administration ,كمبوند تاج سلطان بلوك ٦ عمارة ٤ شقة ٢,ابونا الآريون ,
ميريل سامح,1277506580,2008-02-12,1223465522,MIU,Architecture,رحاب 1 مجموع 97_ عمارة 5_ شقة 56,ابونا يوسف,
كاندل ريمون,1211209860,2009-05-30,1211209455,gr.12,-,كمبوند تاج سلطان بلوك 16عمارة 5,ابونا دانيال,
نيكول فادى شكري,1204747787,2008-08-06,1222345553,grade 12,-,stone park villa d119b,ابونا مينا,
لافلى برسوم,1211316162,12 -5-2007,1284570002,eru,applied arts,95-5-33,ابونا دانيال,
جولى هانى,1282944496,2006-09-05,1224580678,MIU,Architecture,رحاب 2 مجموعة 113 عمارة 14 شقة 12,ابونا دانيال,
جولى ايهاب,1024226883,2007-01-26,1007266261,AUC,Business Informatics (MICT),"Elrehab Group 131, building 27, apartment 31",ابونا دانيال,
جلوريا برسوم,1220272292,2004-10-06,1284570002,Karoli Gaspar University,phsychology,95-5-33,ابونا دانيال,
مارلا هانى,1550694632,2007-12-05,1007327871,NGU,Medicine,Villino villa 8,ابونا دانيال,`;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\s+/g, '').replace(/[^\d]/g, '');
  if (!digits) return null;
  if (/^1[0125]\d{8}$/.test(digits)) {
    return `0${digits}`;
  }
  return digits;
}

function normalizeDob(raw: string): string {
  const clean = raw.replace(/\s+/g, '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean;
  }
  // Handle 8/82007 -> 2007-08-08
  if (/^(\d{1,2})\/(\d{1})(\d{4})$/.test(clean)) {
    const m = clean.match(/^(\d{1,2})\/(\d{1})(\d{4})$/)!;
    const day = m[1].padStart(2, '0');
    const month = m[2].padStart(2, '0');
    const year = m[3];
    return `${year}-${month}-${day}`;
  }
  // Handle DD-MM-YYYY or D-M-YYYY (e.g. 12 -5-2007 -> 2007-05-12)
  const dmy = clean.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    return `${year}-${month}-${day}`;
  }
  throw new Error(`Unrecognized date_of_birth format: "${raw}"`);
}

async function replaceGawalaMembers() {
  const lines = RAW_GAWALA_CSV.trim().split(/\r?\n/);
  const dataLines = lines.slice(1); // skip header
  if (dataLines.length !== 39) {
    throw new Error(`Expected 39 data rows, parsed ${dataLines.length}`);
  }

  const parsedRows = dataLines.map((line, index) => {
    const cols = parseCsvLine(line);
    if (cols.length !== 9) {
      throw new Error(`Row ${index + 1} has ${cols.length} columns instead of 9: ${line}`);
    }
    const [
      fullNameAr,
      memberPhoneRaw,
      dobRaw,
      fatherPhoneRaw,
      universityRaw,
      facultyRaw,
      addressRaw,
      confessionRaw,
      notesRaw,
    ] = cols;

    const memberCode = `GWL-2026-${String(index + 1).padStart(3, '0')}`;
    const fullNameEn = transliterateArabicName(fullNameAr);
    const memberPhone = normalizePhone(memberPhoneRaw);
    const fatherPhone = normalizePhone(fatherPhoneRaw);
    const dob = normalizeDob(dobRaw);

    const uniClean = universityRaw.trim();
    const facClean = facultyRaw.trim() === '-' ? '' : facultyRaw.trim();
    const isGrade12 = /^(gr\.?\s*12|grade\s*12)$/i.test(uniClean);

    const schoolOrCollege = isGrade12
      ? 'Grade 12'
      : facClean
      ? `${uniClean} - ${facClean}`
      : uniClean;
    const schoolOrCollegeEn = schoolOrCollege;
    const academicYear = isGrade12 ? 'ثالثة ثانوي' : 'جامعي';
    const academicYearEn = isGrade12 ? 'Grade 12' : 'University';

    const addressAr = addressRaw.trim() || null;
    const addressEn = addressAr ? translateAddress(addressAr) : null;
    const fatherOfConfession = confessionRaw.trim() || null;
    const notes = notesRaw.trim() || null;

    const missing: string[] = [];
    if (!fatherPhone) missing.push('تليفون الاب');
    if (!addressAr) missing.push('العنوان');
    if (!academicYear) missing.push('السنة الدراسية');
    if (!schoolOrCollege) missing.push('المدرسة / الكلية');
    if (!fatherOfConfession) missing.push('اب الاعتراف');

    return {
      memberCode,
      fullNameAr,
      fullNameEn,
      dob,
      memberPhone,
      fatherPhone,
      addressAr,
      addressEn,
      schoolOrCollege,
      schoolOrCollegeEn,
      academicYear,
      academicYearEn,
      fatherOfConfession,
      notes,
      hasMissingData: missing.length > 0,
      missingFields: missing.join(', ') || null,
    };
  });

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const beforeUnit = await client.query(`SELECT COUNT(*)::int AS cnt FROM members WHERE unit_id = 11`);
    const beforeOther = await client.query(`SELECT COUNT(*)::int AS cnt FROM members WHERE unit_id <> 11`);

    await client.query(`
      DELETE FROM attendance_records
      WHERE member_id IN (SELECT id FROM members WHERE unit_id = 11);
    `);
    await client.query(`
      DELETE FROM member_unit_history
      WHERE member_id IN (SELECT id FROM members WHERE unit_id = 11);
    `);
    const delRes = await client.query(`DELETE FROM members WHERE unit_id = 11;`);

    for (const r of parsedRows) {
      await client.query(
        `
        INSERT INTO members (
          member_code,
          pin_hash,
          unit_id,
          patrol_id,
          patrol_role,
          full_name_ar,
          full_name_en,
          date_of_birth,
          member_phone,
          father_phone,
          address_ar,
          address_en,
          school_or_college,
          school_or_college_en,
          academic_year,
          academic_year_en,
          father_of_confession,
          notes,
          has_missing_data,
          missing_fields,
          is_active,
          updated_at
        )
        VALUES (
          $1, '1234', 11, NULL, 'member',
          $2, $3, $4, $5, $6,
          $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, TRUE, CURRENT_TIMESTAMP
        );
        `,
        [
          r.memberCode,
          r.fullNameAr,
          r.fullNameEn,
          r.dob,
          r.memberPhone,
          r.fatherPhone,
          r.addressAr,
          r.addressEn,
          r.schoolOrCollege,
          r.schoolOrCollegeEn,
          r.academicYear,
          r.academicYearEn,
          r.fatherOfConfession,
          r.notes,
          r.hasMissingData,
          r.missingFields,
        ]
      );
    }

    await client.query(
      `
      INSERT INTO audit_logs (user_id, unit_id, action_type, title_ar, title_en, description_ar, description_en, metadata)
      VALUES (
        (SELECT id FROM users WHERE email = 'admin@scouts.org' LIMIT 1),
        11,
        'member_created',
        'تحديث كامل لبيانات فرقة الجوالة',
        'Replaced Gawala Roster',
        $1,
        $2,
        $3::jsonb
      );
      `,
      [
        `تم حذف ${delRes.rowCount} سجل قديم وإضافة ${parsedRows.length} عضو جديد لفرقة الجوالة`,
        `Removed ${delRes.rowCount} old Gawala records and inserted ${parsedRows.length} new Gawala members`,
        JSON.stringify({ unit_id: 11, removed: delRes.rowCount, inserted: parsedRows.length }),
      ]
    );

    await client.query('COMMIT');

    const afterUnit = await client.query(`
      SELECT member_code, full_name_ar, member_phone, father_phone, TO_CHAR(date_of_birth, 'YYYY-MM-DD') AS dob,
             school_or_college, academic_year, father_of_confession, has_missing_data, missing_fields
      FROM members
      WHERE unit_id = 11
      ORDER BY member_code ASC;
    `);
    const afterOther = await client.query(`SELECT COUNT(*)::int AS cnt FROM members WHERE unit_id <> 11`);
    const totalCount = await client.query(`SELECT COUNT(*)::int AS cnt FROM members`);

    console.log(
      JSON.stringify(
        {
          before: { gawala: beforeUnit.rows[0].cnt, otherUnits: beforeOther.rows[0].cnt },
          deletedGawala: delRes.rowCount,
          insertedGawala: parsedRows.length,
          after: {
            gawala: afterUnit.rows.length,
            otherUnits: afterOther.rows[0].cnt,
            totalMembers: totalCount.rows[0].cnt,
          },
          sampleInserted: afterUnit.rows.slice(0, 5),
          specialCases: afterUnit.rows.filter((r) =>
            ['GWL-2026-007', 'GWL-2026-016', 'GWL-2026-033', 'GWL-2026-034', 'GWL-2026-035'].includes(r.member_code)
          ),
        },
        null,
        2
      )
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

replaceGawalaMembers()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Failed to replace Gawala members:', err);
    process.exit(1);
  });
