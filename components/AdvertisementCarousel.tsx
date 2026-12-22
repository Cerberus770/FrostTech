'use client';

import { useEffect, useState } from 'react';

const ADVERTISEMENT_IMAGES = [
  '/advertisements/ad-1.jpg',
  '/advertisements/ad-2.jpg',
  '/advertisements/ad-3.jpg',
  '/advertisements/ad-4.jpg',
  '/advertisements/ad-5.jpg',
  '/advertisements/ad-6.jpg',
];

export default function AdvertisementCarousel() {
  const [adSlide, setAdSlide] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setAdSlide((prev) => (prev + 1) % ADVERTISEMENT_IMAGES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  return (
    <section
      style={{
        maxWidth: '920px',
        margin: '0 auto',
        padding: '1.25rem 5% 1.5rem',
      }}
    >
      <div style={{ position: 'relative' }}>
        <style>{`
          .ft-ad-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 14px;
          }
          @media (max-width: 767px) {
            .ft-ad-grid {
              grid-template-columns: 1fr;
              max-width: 310px;
              margin: 0 auto;
            }
            .ft-ad-secondary {
              display: none !important;
            }
          }
        `}</style>

        <div className="ft-ad-grid">
          {[0, 1, 2].map((offset) => {
            const idx = (adSlide + offset) % ADVERTISEMENT_IMAGES.length;
            return (
              <div
                key={`${idx}-${offset}`}
                className={offset > 0 ? 'ft-ad-secondary' : undefined}
                style={{
                  aspectRatio: '4 / 5',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  boxShadow: '0 6px 18px rgba(15, 23, 42, 0.1)',
                  border: '1px solid #e2e8f0',
                  background: '#ffffff',
                }}
              >
                <img
                  src={ADVERTISEMENT_IMAGES[idx]}
                  alt={`FrostTech Advertisement ${idx + 1}`}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              </div>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="Previous advertisement"
          onClick={() => setAdSlide((prev) => (prev - 1 + ADVERTISEMENT_IMAGES.length) % ADVERTISEMENT_IMAGES.length)}
          style={{
            position: 'absolute',
            left: '-14px',
            top: '50%',
            transform: 'translateY(-50%)',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#0f172a',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.14)',
            zIndex: 3,
          }}
        >
          <i className="fa-solid fa-chevron-left"></i>
        </button>

        <button
          type="button"
          aria-label="Next advertisement"
          onClick={() => setAdSlide((prev) => (prev + 1) % ADVERTISEMENT_IMAGES.length)}
          style={{
            position: 'absolute',
            right: '-14px',
            top: '50%',
            transform: 'translateY(-50%)',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#0f172a',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.14)',
            zIndex: 3,
          }}
        >
          <i className="fa-solid fa-chevron-right"></i>
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '0.85rem' }}>
        {ADVERTISEMENT_IMAGES.map((_, idx) => (
          <span
            key={idx}
            onClick={() => setAdSlide(idx)}
            style={{
              width: adSlide === idx ? '22px' : '8px',
              height: '8px',
              borderRadius: '999px',
              background: adSlide === idx ? '#052e80' : '#cbd5e1',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          ></span>
        ))}
      </div>
    </section>
  );
}
