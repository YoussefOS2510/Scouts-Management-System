/**
 * Scoutipedia Educational Material Template Generator
 * Downloads a structured Scout educational guide/lesson template for leaders.
 */

export async function downloadScoutipediaTemplate(isAr: boolean = true) {
  try {
    const res = await fetch('/api/scoutipedia/settings').catch(() => null);
    if (res && res.ok) {
      const data = await res.json();
      if (data?.success && data?.template_file?.file_url) {
        const customUrl = data.template_file.file_url;
        const customName = data.template_file.file_name || (isAr ? 'قالب_الكشافوبيديا_المعتمد' : 'Scoutipedia_Template');
        const a = document.createElement('a');
        a.href = customUrl;
        a.download = customName;
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
    }
  } catch {}

  const title = isAr
    ? 'قالب إعداد محتوى ودليل تدريب كشفي - الكشافوبيديا'
    : 'Scoutipedia Educational Content & Field Guide Template';

  const content = isAr
    ? `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, Tahoma, sans-serif; margin: 40px; color: #1e293b; line-height: 1.6; }
    h1 { color: #1e3a8a; border-bottom: 3px solid #3b82f6; padding-bottom: 12px; }
    h2 { color: #0369a1; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-top: 24px; }
    .meta-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin: 20px 0; }
    .meta-box table { width: 100%; border-collapse: collapse; }
    .meta-box td { padding: 8px; vertical-align: top; }
    .meta-box td.label { font-weight: bold; width: 25%; color: #334155; }
    .step-box { background: #ffffff; border-right: 4px solid #3b82f6; padding: 12px 16px; margin-bottom: 16px; background: #f1f5f9; }
    .safety-alert { background: #fff1f2; border: 1px solid #fecdd3; border-right: 4px solid #e11d48; padding: 12px 16px; border-radius: 6px; margin: 16px 0; color: #9f1239; }
    ul, ol { padding-right: 20px; }
  </style>
</head>
<body>
  <h1>⚜️ كشافة السيدة العذراء بالرحاب — الكشافوبيديا (Scoutipedia)</h1>
  <p><strong>قالب رسمي معتمد لإعداد ورفع المواد التعليمية، الأدلة الإرشادية، والعروض التقديمية</strong></p>

  <div class="meta-box">
    <table>
      <tr>
        <td class="label">عنوان المادة التعليمية:</td>
        <td>[اكتب هنا عنوان الموضوع، مثال: شرح عقدة الوتد وتطبيقاتها الميدانية]</td>
      </tr>
      <tr>
        <td class="label">المرحلة الكشفية المستهدفة:</td>
        <td>[ ] أشبال/زهرات &nbsp;&nbsp; [ ] فتيان/مرشدات &nbsp;&nbsp; [ ] متقدم/رائدات &nbsp;&nbsp; [ ] جوالة &nbsp;&nbsp; [ ] عام للفوج</td>
      </tr>
      <tr>
        <td class="label">اسم القائد المُعد:</td>
        <td>[اسم القائد / الوحدة]</td>
      </tr>
      <tr>
        <td class="label">التصنيف الكشفي:</td>
        <td>[فنون وحبال / تخييم وحياة الخلاء / إسعافات / ملاحة وبوصلة / تقاليد كشفية]</td>
      </tr>
      <tr>
        <td class="label">مستوى الصعوبة:</td>
        <td>[ ] مبتدئ (Easy) &nbsp;&nbsp; [ ] متوسط (Medium) &nbsp;&nbsp; [ ] متقدم (Hard)</td>
      </tr>
    </table>
  </div>

  <h2>1. الأهداف التعليمية والمهارية (Objectives)</h2>
  <ul>
    <li>الهدف المعرفي: أن يتعرف الكشاف على...</li>
    <li>الهدف المهاري: أن يتقن الكشاف عملياً...</li>
    <li>الهدف الوجداني: تنمية روح الاعتماد على النفس والعمل الجماعي بالطليعة.</li>
  </ul>

  <h2>2. المهمات والأدوات المطلوبة (Required Equipment)</h2>
  <ul>
    <li>الأداة الأولى: [مثال: حبال تدريب بقطر 6 ملم بطول مترين]</li>
    <li>الأداة الثانية: [مثال: عصي وأخشاب ريادية]</li>
    <li>الأداة الثالثة: [مثال: كتيب القواعد وشارات الجدارة]</li>
  </ul>

  <div class="safety-alert">
    <strong>⚠️ اشتراطات وإجراءات السلامة والأمان (Safety Note):</strong><br>
    [اكتب هنا تنبيهات السلامة الهامة أثناء تنفيذ المهارة، وإرشادات الإسعاف والوقاية]
  </div>

  <h2>3. الخطوات التنفيذية والشرح العملي (Step-by-Step Guide)</h2>
  
  <div class="step-box">
    <h3>الخطوة الأولى: التمهيد وتجهيز الأدوات</h3>
    <p>[شرح الخطوة بالتفصيل مع إشارة للصور أو التوضيحات المرفقة]</p>
  </div>

  <div class="step-box">
    <h3>الخطوة الثانية: التطبيق العملي والتدريب</h3>
    <p>[شرح الخطوة بالتفصيل وأهم النقاط التي يجب أن يلاحظها قائد الطليعة]</p>
  </div>

  <div class="step-box">
    <h3>الخطوة الثالثة: التقييم والمسابقة التطبيقية</h3>
    <p>[كيفية اختبار الكشافين والتأكد من إتقانهم للمهارة الكشفية بنجاح]</p>
  </div>

  <h2>4. شارات الهواية والجدارة المرتبطة بالموضوع</h2>
  <p>[اسم الشارة الكشفية المرتبطة بهذا النشاط ومتطلباتها]</p>

  <hr style="margin-top: 40px; border: 0; border-top: 1px solid #e2e8f0;">
  <p style="font-size: 11px; color: #64748b; text-align: center;">
    منظومة إدارة الكشافة — الموسوعة الكشفية الرقمية (Scoutipedia)
  </p>
</body>
</html>`
    : `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; margin: 40px; color: #1e293b; line-height: 1.6; }
    h1 { color: #1e3a8a; border-bottom: 3px solid #3b82f6; padding-bottom: 12px; }
    h2 { color: #0369a1; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-top: 24px; }
    .meta-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin: 20px 0; }
    .meta-box table { width: 100%; border-collapse: collapse; }
    .meta-box td { padding: 8px; vertical-align: top; }
    .meta-box td.label { font-weight: bold; width: 25%; color: #334155; }
    .step-box { background: #f1f5f9; border-left: 4px solid #3b82f6; padding: 12px 16px; margin-bottom: 16px; }
    .safety-alert { background: #fff1f2; border: 1px solid #fecdd3; border-left: 4px solid #e11d48; padding: 12px 16px; border-radius: 6px; margin: 16px 0; color: #9f1239; }
    ul, ol { padding-left: 20px; }
  </style>
</head>
<body>
  <h1>⚜️ St. Mary Scouts Rehab — Scoutipedia</h1>
  <p><strong>Official Template for Educational Guides, Presentation Slides & Manuals</strong></p>

  <div class="meta-box">
    <table>
      <tr>
        <td class="label">Lesson / Guide Title:</td>
        <td>[e.g., Clove Hitch Knot Tutorial & Field Applications]</td>
      </tr>
      <tr>
        <td class="label">Target Scout Unit(s):</td>
        <td>[ ] Cubs/Brownies &nbsp;&nbsp; [ ] Scouts/Guides &nbsp;&nbsp; [ ] Advanced Scouts &nbsp;&nbsp; [ ] All Units</td>
      </tr>
      <tr>
        <td class="label">Author / Leader:</td>
        <td>[Leader Name / Section]</td>
      </tr>
      <tr>
        <td class="label">Category:</td>
        <td>[Pioneering & Knots / Campcraft / First Aid / Navigation / Traditions]</td>
      </tr>
      <tr>
        <td class="label">Difficulty:</td>
        <td>[ ] Easy &nbsp;&nbsp; [ ] Medium &nbsp;&nbsp; [ ] Hard</td>
      </tr>
    </table>
  </div>

  <h2>1. Educational Objectives</h2>
  <ul>
    <li>Knowledge: Scouts will understand...</li>
    <li>Skill: Scouts will master practically...</li>
    <li>Values: Foster self-reliance, teamwork, and patrol spirit.</li>
  </ul>

  <h2>2. Required Equipment & Materials</h2>
  <ul>
    <li>Item 1: [e.g. 6mm training ropes, 2 meters]</li>
    <li>Item 2: [e.g. Pioneering spars and wood poles]</li>
  </ul>

  <div class="safety-alert">
    <strong>⚠️ Safety Note & Risk Assessment:</strong><br>
    [Important safety rules, precautions, and hazard prevention tips]
  </div>

  <h2>3. Step-by-Step Instructions</h2>
  <div class="step-box">
    <h3>Step 1: Introduction & Preparation</h3>
    <p>[Explain step details, diagrams, or references]</p>
  </div>
  <div class="step-box">
    <h3>Step 2: Practical Application</h3>
    <p>[Step-by-step patrol execution instructions]</p>
  </div>
  <div class="step-box">
    <h3>Step 3: Review & Evaluation Challenge</h3>
    <p>[How to verify proficiency and badge completion]</p>
  </div>

  <hr style="margin-top: 40px; border: 0; border-top: 1px solid #e2e8f0;">
  <p style="font-size: 11px; color: #64748b; text-align: center;">
    Scout Organization Management Platform — Scoutipedia
  </p>
</body>
</html>`;

  const blob = new Blob([content], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = isAr ? 'قالب_المحتوى_الكشفي_الكشافوبيديا.doc' : 'Scoutipedia_Educational_Template.doc';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
