import { Link } from 'react-router-dom';

// Set this to an address you check, so visitors can ask for their data to be deleted.
const CONTACT_EMAIL = '';

const section = { marginBottom: 28 };
const h2 = { fontSize: 19, fontWeight: 700, color: 'var(--black)', margin: '0 0 10px 0' };
const p = { fontSize: 15, lineHeight: 1.7, color: 'var(--gray-500)', margin: '0 0 10px 0' };
const li = { ...p, margin: '0 0 6px 0' };

export default function PrivacyPage() {
  return (
    <div style={{ paddingTop: 140, paddingBottom: 100 }}>
      <div className="container" style={{ maxWidth: 760 }}>
        <h1 className="section-heading" style={{ marginBottom: 12 }}>Privacy note</h1>
        <p style={{ ...p, marginBottom: 32 }}>
          This page explains what this resume screener stores when you use it, and for how long.
        </p>

        <div style={section}>
          <h2 style={h2}>Session cookie</h2>
          <p style={p}>
            When you open the site, the server sets one cookie that gives your browser an anonymous visitor ID.
            It is used to keep your uploads separate from other visitors and to apply fair-use rate limits.
            It is not used for advertising and is not shared with anyone. It expires after 30 days without a visit.
          </p>
        </div>

        <div style={section}>
          <h2 style={h2}>Visit information</h2>
          <p style={p}>For each visitor ID, the server records:</p>
          <ul style={{ paddingLeft: 20, margin: 0 }}>
            <li style={li}>your IP address and browser/device type (user agent)</li>
            <li style={li}>when you first and last visited, which pages you opened, and the site that linked you here</li>
            <li style={li}>how many requests, uploads and screening runs you made</li>
          </ul>
          <p style={p}>
            This is visible only to the site owner, to see whether and how the site is used and to stop abuse.
            The list of individual page views is deleted automatically after 90 days.
          </p>
        </div>

        <div style={section}>
          <h2 style={h2}>Resumes and screening data</h2>
          <p style={p}>
            Resumes you upload, the details extracted from them, the job descriptions you enter, and the screening
            results are stored in the site&apos;s database under your visitor ID. To extract details and score
            candidates, resume text and job descriptions are sent to an AI model provider through OpenRouter.
            Don&apos;t upload resumes you aren&apos;t allowed to share.
          </p>
          <p style={p}>
            This data is deleted automatically 30 days after your last visit. You can delete it at any time with
            the <strong>Clear My Data</strong> button on the screener or Candidate DB page.
          </p>
        </div>

        <div style={section}>
          <h2 style={h2}>Questions or deletion requests</h2>
          <p style={p}>
            {CONTACT_EMAIL ? (
              <>Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> to ask what is stored about you or to have your visit information deleted.</>
            ) : (
              <>Contact the site owner to ask what is stored about you or to have your visit information deleted.</>
            )}
          </p>
        </div>

        <Link to="/" className="btn btn-secondary btn-sm">Back to the screener</Link>
      </div>
    </div>
  );
}
