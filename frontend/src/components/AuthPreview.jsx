import { useState, useEffect } from 'react';

const SAMPLE_EXCHANGE = [
  {
    id: 1,
    from: 'Rohan',
    mine: false,
    text: 'Still awake? Just pushed the cursor pagination fix.',
    time: '23:41',
  },
  {
    id: 2,
    from: 'You',
    mine: true,
    text: 'Listening to late-night lo-fi and testing it now.',
    time: '23:42',
  },
  {
    id: 3,
    from: 'Rohan',
    mine: false,
    text: 'Voice notes + WebRTC audio are live on channel 2.',
    time: '23:43',
  },
];

export default function AuthPreview() {
  const [visibleCount, setVisibleCount] = useState(1);

  useEffect(() => {
    const id = setInterval(() => {
      setVisibleCount((c) => (c >= SAMPLE_EXCHANGE.length ? 1 : c + 1));
    }, 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="auth-preview-panel">
      <div className="auth-preview-header">
        <span className="signal-dot" />
        <span className="mono-label">NIGHT SHIFT • CS CAPSTONE</span>
      </div>

      <div className="auth-preview-stream">
        {SAMPLE_EXCHANGE.slice(0, visibleCount).map((item) => (
          <div
            key={item.id}
            className={`preview-note ${item.mine ? 'mine' : 'theirs'}`}
          >
            {!item.mine && <span className="preview-author">{item.from}</span>}
            <p>{item.text}</p>
            <span className="preview-time">{item.time}</span>
          </div>
        ))}
      </div>

      <div className="auth-preview-footer">
        <span className="scribble-typing" aria-hidden="true">
          <svg width="46" height="14" viewBox="0 0 46 14">
            <path
              d="M2 8 Q 8 2, 14 8 T 26 8 T 38 8 T 44 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span className="mono-label">Priya is jotting a note…</span>
      </div>
    </div>
  );
}
