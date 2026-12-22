import { ImageResponse } from 'next/og';
import { FEATURE_FLAGS } from '@/lib/features';

export const alt = 'Electrohub — ECE & Engineering Club Community';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#08090A',
          backgroundImage:
            'radial-gradient(circle at 82% 18%, rgba(59, 130, 246, 0.16), transparent 45%), radial-gradient(circle at 18% 85%, rgba(250, 249, 246, 0.06), transparent 40%)',
          padding: '64px 72px',
          color: '#FAF9F6',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        }}
      >
        {/* Top bar: Emblem + ECE Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '12px',
                backgroundColor: '#0A0A0A',
                border: '1px solid #26272B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                width="28"
                height="28"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#FAF9F6"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <rect x="9" y="9" width="6" height="6" />
                <path d="M15 2v2" />
                <path d="M15 20v2" />
                <path d="M2 15h2" />
                <path d="M2 9h2" />
                <path d="M20 15h2" />
                <path d="M20 9h2" />
                <path d="M9 2v2" />
                <path d="M9 20v2" />
              </svg>
            </div>
            <span
              style={{
                fontSize: '28px',
                fontWeight: 600,
                letterSpacing: '-0.02em',
                color: '#FAF9F6',
              }}
            >
              Electrohub
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '8px 16px',
              borderRadius: '8px',
              backgroundColor: '#101113',
              border: '1px solid #222326',
              color: '#B2B7C0',
              fontSize: '18px',
              fontWeight: 500,
            }}
          >
            ECE &amp; Engineering Collective
          </div>
        </div>

        {/* Center Hero */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '20px',
            maxWidth: '940px',
          }}
        >
          <div
            style={{
              fontSize: '60px',
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
              color: '#FAF9F6',
            }}
          >
            Hardware builds, hackathons, and faculty mentorship.
          </div>
          <div
            style={{
              fontSize: '26px',
              lineHeight: 1.45,
              color: '#B2B7C0',
            }}
          >
            ECE &amp; engineering student collective for hardware builds, hackathon
            teams, workshops, and faculty problem matching.
          </div>
        </div>

        {/* Bottom bar: Feature pills + URL */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid #222326',
            paddingTop: '28px',
          }}
        >
          <div style={{ display: 'flex', gap: '12px' }}>
            {[
              'Community Feed',
              'Events & Hackathons',
              FEATURE_FLAGS.facultyMatch ? 'Faculty Finder' : 'Leaderboard',
            ].map(
              (label) => (
                <div
                  key={label}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: '#101113',
                    border: '1px solid #222326',
                    color: '#E2E4E9',
                    fontSize: '18px',
                  }}
                >
                  {label}
                </div>
              )
            )}
          </div>
          <div
            style={{
              fontSize: '20px',
              color: '#60A5FA',
              fontWeight: 500,
            }}
          >
            electrohub-gamma.vercel.app
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
