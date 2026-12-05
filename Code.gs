/**
 * NYAYA – Google Apps Script backend (Google Forms version)
 *
 * 1) Run setupNyaya() ONCE. It creates the "Nyaya Complaints" Google Form and a linked
 *    Google Sheet, and prints their links in the Execution log.
 * 2) Deploy as a Web app. The chatbot POSTs each completed conversation here; this script
 *    saves audio/images to Drive and submits everything as a response to the Google Form.
 *
 * Complaint number format: NV-YYYYMMDD-001 (serial restarts every day).
 */
const FOLDER_NAME = 'Nyaya Evidence (Audio & Images)';

const CH = {
  language: ['English', 'Hindi'],
  age: ['18–25', '26–35', '36–45', '46+'],
  gender: ['Female', 'Male', 'Other / Prefer not to say'],
  platform: ['Urban Company', 'Snabbit', 'Yes Madam', 'Zepto', 'Blinkit', 'Swiggy', 'Zomato', 'Amazon', 'Ola / Uber / Rapido', 'Other'],
  sector: ['Home services', 'Quick commerce', 'Food delivery', 'E-commerce delivery', 'Ride-hailing', 'Other'],
  duration: ['Less than 6 months', '6 months–1 year', '1–3 years', 'More than 3 years'],
  problems: ['Long or inflexible working hours', 'Unexpected payment deductions', 'Difficulty contacting platform support',
    'Insufficient bookings or work', 'Cancellation penalty or fine', 'Unsafe working conditions',
    'Unfair ratings or customer complaints', 'Account blocked or deactivated', 'Delayed payment or incentives',
    'Target pressure', 'Discrimination or unfair treatment', 'Other'],
  benefits: ['Yes', 'No', 'Not sure'],
  benefitExp: ['Good', 'Partly delivered', 'Bad', 'Not aware', 'Not availed'],
  reported: ['Yes', 'No'],
  reportedTo: ['Platform customer support', 'Worker association or NGO', 'Labour department', 'Police', 'Other'],
  resolved: ['Yes', 'Partly', 'No'],
  shram: ['Registered', 'Not registered', 'Tried, but could not complete', 'Not sure', 'Prefer not to say'],
  evidenceType: ['Voice', 'Images', 'Skipped'],
  consent: ['Yes']
};
// [key, form question title, type]  (order = order in the Form)
const FIELDS = [
  ['id', 'Complaint Number', 'text'],
  ['language', 'Language', 'mc'],
  ['age', 'Q1. Age', 'mc'],
  ['gender', 'Q2. Gender', 'mc'],
  ['platform', 'Q3. Platform', 'mc'],
  ['sector', 'Q4. Sector', 'mc'],
  ['duration', 'Q5. Duration on platform', 'mc'],
  ['problems', 'Q6. Problems', 'cb'],
  ['benefits', 'Q7. Social-security or welfare benefits', 'mc'],
  ['benefitExp', 'Q8. Experience of benefits', 'mc'],
  ['reported', 'Q10a. Reported a problem', 'mc'],
  ['reportedTo', 'Q10b. Reported to whom/where', 'cb'],
  ['resolved', 'Q10c. Problem resolved?', 'mc'],
  ['shram', 'Q11. e-Shram status', 'mc'],
  ['evidenceType', 'Evidence type', 'mc'],
  ['audioLink', 'Voice complaint (audio link)', 'text'],
  ['audioSeconds', 'Audio length (seconds)', 'text'],
  ['imageLinks', 'Uploaded images (links)', 'para'],
  ['name', 'Worker name', 'text'],
  ['phone', 'Phone', 'text'],
  ['city', 'City', 'text'],
  ['consent', 'Consent to share recording and answers', 'mc']
];

/** RUN THIS ONCE from the Apps Script editor (select setupNyaya, click Run). */
function setupNyaya() {
  const form = FormApp.create('Nyaya Complaints');
  form.setDescription('Complaints registered through the Nyaya Vaani chatbot. Responses are submitted automatically by the chatbot.');
  FIELDS.forEach(function (f) {
    const key = f[0], title = f[1], type = f[2];
    let it;
    if (type === 'mc') it = form.addMultipleChoiceItem().setTitle(title).setChoiceValues(CH[key]);
    else if (type === 'cb') it = form.addCheckboxItem().setTitle(title).setChoiceValues(CH[key]);
    else if (type === 'para') it = form.addParagraphTextItem().setTitle(title);
    else it = form.addTextItem().setTitle(title);
    it.setRequired(false);
  });
  const ss = SpreadsheetApp.create('Nyaya Complaints (Responses)');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
  PropertiesService.getScriptProperties().setProperty('FORM_ID', form.getId());
  Logger.log('FORM (share/edit): ' + form.getEditUrl());
  Logger.log('FORM (public view): ' + form.getPublishedUrl());
  Logger.log('RESPONSES SHEET: ' + ss.getUrl());
  Logger.log('Now deploy as Web app and copy the /exec URL into index.html');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    const d = JSON.parse(e.postData.contents);
    const formId = PropertiesService.getScriptProperties().getProperty('FORM_ID');
    if (!formId) return json_({ ok: false, error: 'Run setupNyaya() first' });
    const form = FormApp.openById(formId);

    d.id = nextId_();
    const folder = getFolder_();
    if (d.audio && d.audio.data) {
      const mime = d.audio.mime || 'audio/webm';
      const ext = mime.indexOf('mp4') > -1 ? 'm4a' : mime.indexOf('ogg') > -1 ? 'ogg' : 'webm';
      d.audioLink = folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.audio.data), mime, d.id + '-voice.' + ext)).getUrl();
      d.audioSeconds = String(d.audioSeconds || '');
    } else { d.audioSeconds = ''; }
    if (d.images && d.images.length) {
      d.imageLinks = d.images.slice(0, 3).map(function (im, i) {
        return folder.createFile(Utilities.newBlob(Utilities.base64Decode(im.data), im.mime || 'image/jpeg', d.id + '-img' + (i + 1) + '.jpg')).getUrl();
      }).join('\n');
    }
    d.consent = d.consent ? 'Yes' : '';
    if (d.phone) d.phone = String(d.phone);

    const resp = form.createResponse();
    const items = form.getItems();
    FIELDS.forEach(function (f, i) {
      const key = f[0], type = f[2], v = d[key];
      if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
      const item = items[i];
      try {
        if (type === 'mc') { if (CH[key].indexOf(v) < 0) return; resp.withItemResponse(item.asMultipleChoiceItem().createResponse(v)); }
        else if (type === 'cb') { const vals = [].concat(v).filter(function (x) { return CH[key].indexOf(x) > -1; }); if (vals.length) resp.withItemResponse(item.asCheckboxItem().createResponse(vals)); }
        else if (type === 'para') resp.withItemResponse(item.asParagraphTextItem().createResponse(String(v)));
        else resp.withItemResponse(item.asTextItem().createResponse(String(v)));
      } catch (err) { /* skip a value the Form does not accept */ }
    });
    resp.submit();
    return json_({ ok: true, id: d.id });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}
function doGet() { return json_({ ok: true, service: 'Nyaya' }); }

function nextId_() {
  const p = PropertiesService.getScriptProperties();
  const day = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  const n = (p.getProperty('N_' + day) ? parseInt(p.getProperty('N_' + day), 10) : 0) + 1;
  p.setProperty('N_' + day, String(n));
  return 'NV-' + day + '-' + ('000' + n).slice(-3);
}
function getFolder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
