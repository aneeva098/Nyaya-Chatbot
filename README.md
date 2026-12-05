# Nyaya Vaani (न्याय वाणी)

A bilingual (English / हिन्दी) complaint chatbot for gig and platform workers.
Workers answer multiple-choice questions, optionally add a **voice recording** or **images**, and receive a complaint number
(`NV-YYYYMMDD-001`). Every complaint is submitted into a **Google Form**, with a linked **Google Sheet**, and evidence files are saved in **Google Drive**.

## Files
| File | Purpose |
|---|---|
| `index.html` | The chatbot (single file, no build step). Host on Netlify / GitHub Pages. |
| `Code.gs` | Google Apps Script backend: creates the Form, saves evidence to Drive, submits responses. |

## Setup
1. Go to [script.google.com](https://script.google.com) > New project. Paste `Code.gs`.
2. Select the function **`setupNyaya`** and click **Run** (once only). Approve permissions. The execution log prints the Form and Sheet links.
3. **Deploy > New deployment > Web app**: Execute as *Me*, access *Anyone*. Copy the `/exec` URL.
4. In `index.html` set `const SCRIPT_URL = "<your /exec URL>";`
5. Host `index.html` over HTTPS (needed for the microphone) and make the site public.

After editing `Code.gs`, redeploy via **Deploy > Manage deployments > Edit > New version**.

## Notes
- Complaint number resets its serial each day.
- Do not share the Form's response sheet widely: it can contain phone numbers and audio links.
- Keep `SCRIPT_URL` empty in the repo if you prefer; set it in your deployed copy.
