import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { LogoMark } from './Logo';

const STORAGE_KEY = 'hrez_tour_done_v1';
export const START_TOUR_EVENT = 'hrez:start-tour';

/** Steps point at elements by id. A missing target (e.g. no results yet) shows the step centred. */
const STEPS = [
  {
    title: 'Welcome to HRez 👋',
    body: 'Screen resumes with AI, email your shortlist and run background checks, all in one place. This tour takes about 30 seconds.',
  },
  {
    target: 'tour-job',
    title: '1 · Describe the role',
    body: 'Pick a preset or paste your own job description. Candidates are scored against this.',
  },
  {
    target: 'tour-resumes',
    title: '2 · Add resumes',
    body: 'Drop PDFs or .txt files here. Scanned PDFs go through OCR. No resumes handy? “Load Sample Resumes” at the top fills in a few to try.',
  },
  {
    target: 'run-screening-btn',
    title: '3 · Run the AI analysis',
    body: 'Every candidate gets a 1–10 fit score, strengths, gaps and a short justification, ranked best first.',
  },
  {
    target: 'mail-btn',
    title: '4 · Shortlist, email & check',
    body: 'Tick the candidates moving forward and hit MAIL: they get a next-round email and everyone else a polite regret. Use “Background check” on any card for an OSINT report. Everything works in demo mode; sending email just needs a quick email sign-in.',
  },
];

const PAD = 8;

function readDone() {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
function markDone() {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    /* private mode: the tour may show again next visit, which is fine */
  }
}

/** Ask the tour to start (e.g. from a "How it works" button). */
export function startTour() {
  window.dispatchEvent(new Event(START_TOUR_EVENT));
}

export default function Tour() {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const cardRef = useRef(null);
  const [cardPos, setCardPos] = useState({ top: 0, left: 0, placement: 'center' });

  const step = STEPS[index];

  // Auto-start once for first-time visitors; any time on request
  useEffect(() => {
    const begin = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(START_TOUR_EVENT, begin);
    const t = readDone() ? null : setTimeout(begin, 900);
    return () => {
      window.removeEventListener(START_TOUR_EVENT, begin);
      if (t) clearTimeout(t);
    };
  }, []);

  const close = useCallback(() => {
    markDone();
    setOpen(false);
  }, []);

  const next = useCallback(() => (index < STEPS.length - 1 ? setIndex(index + 1) : close()), [index, close]);
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Scroll the target into view, then keep the spotlight on it while the page scrolls or resizes
  useEffect(() => {
    if (!open) return;
    const el = step.target ? document.getElementById(step.target) : null;
    if (!el) {
      setRect(null);
      return;
    }
    // Tall targets (taller than ~half the screen) align to the top so their heading stays visible
    const tall = el.getBoundingClientRect().height > window.innerHeight * 0.5;
    el.style.scrollMarginTop = tall ? '90px' : '';
    el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'smooth' });
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
      });
    };
    measure();
    const settle = setTimeout(measure, 450); // after smooth scrolling finishes
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [open, step]);

  // Place the card next to the spotlight (below if it fits, else above), clamped to the viewport
  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const card = cardRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!rect || vw < 640) {
      setCardPos({ placement: rect ? 'bottom-sheet' : 'center' });
      return;
    }
    const gap = 14;
    const left = Math.min(Math.max(16, rect.left + rect.width / 2 - card.width / 2), vw - card.width - 16);
    let top = rect.top + rect.height + gap;
    if (top + card.height > vh - 16) top = rect.top - card.height - gap;
    if (top < 16) top = Math.min(vh - card.height - 16, Math.max(16, rect.top + 16)); // target taller than viewport
    setCardPos({ top, left, placement: 'anchored' });
  }, [open, rect, index]);

  // Keyboard: Esc skips, arrows move
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close, next, back]);

  useEffect(() => {
    if (open) cardRef.current?.focus();
  }, [open, index]);

  if (!open) return null;

  const isLast = index === STEPS.length - 1;
  const cardStyle =
    cardPos.placement === 'anchored' ? { top: cardPos.top, left: cardPos.left } : {};

  return (
    <div className="tour-root">
      {/* Blocks clicks on the page while the tour is open; dims everything when nothing is targeted */}
      <div className={`tour-blocker ${rect ? '' : 'tour-blocker-dim'}`} onClick={(e) => e.stopPropagation()} />
      {rect && (
        <div
          className="tour-spotlight"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
          aria-hidden="true"
        />
      )}

      <div
        ref={cardRef}
        className={`tour-card tour-card-${cardPos.placement}`}
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
      >
        <button type="button" className="icon-btn tour-close" onClick={close} aria-label="Skip tour">
          <X size={16} />
        </button>
        {index === 0 && <LogoMark size={40} />}
        <h3 id="tour-title">{step.title}</h3>
        <p id="tour-body">{step.body}</p>

        <div className="tour-footer">
          <div className="tour-dots" aria-label={`Step ${index + 1} of ${STEPS.length}`}>
            {STEPS.map((_, i) => (
              <span key={i} className={i === index ? 'active' : ''} />
            ))}
          </div>
          <div className="tour-buttons">
            {index === 0 ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={close}>Skip tour</button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={back}><ArrowLeft size={14} /> Back</button>
            )}
            <button type="button" className="btn btn-mail btn-sm tour-next" onClick={next}>
              {isLast ? 'Start screening' : index === 0 ? 'Show me' : 'Next'} {!isLast && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
        {index > 0 && !isLast && (
          <button type="button" className="link-btn tour-skip" onClick={close}>Skip tour</button>
        )}
      </div>
    </div>
  );
}
