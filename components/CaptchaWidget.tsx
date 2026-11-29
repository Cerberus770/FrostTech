'use client';

import { useEffect, useRef, useState } from 'react';

interface CaptchaWidgetProps {
  verified: boolean;
  onVerify: (isVerified: boolean) => void;
  error?: string;
}

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      render: (
        container: HTMLElement,
        parameters: {
          sitekey: string;
          theme?: 'light' | 'dark';
          size?: 'normal' | 'compact';
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => number;
      reset: (widgetId?: number) => void;
    };
  }
}

const DEFAULT_TEST_SITE_KEY = '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI';
const RECAPTCHA_SCRIPT_ID = 'google-recaptcha-v2-script';

export default function CaptchaWidget({ verified, onVerify, error }: CaptchaWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<number | null>(null);
  const onVerifyRef = useRef(onVerify);
  const [verifying, setVerifying] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    onVerifyRef.current = onVerify;
  }, [onVerify]);

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || DEFAULT_TEST_SITE_KEY;

    const renderWidget = () => {
      if (cancelled || !containerRef.current || !window.grecaptcha?.render) return;
      if (widgetIdRef.current !== null) return;

      // Mount into a fresh inner element to avoid React StrictMode double-render collisions
      containerRef.current.innerHTML = '';
      const target = document.createElement('div');
      containerRef.current.appendChild(target);

      try {
        widgetIdRef.current = window.grecaptcha.render(target, {
          sitekey: siteKey,
          theme: 'light',
          callback: async (token: string) => {
            setLocalError('');
            setVerifying(true);
            try {
              const res = await fetch('/api/recaptcha/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token }),
              });
              const data = await res.json();
              if (res.ok && data.success) {
                onVerifyRef.current(true);
              } else {
                setLocalError(data.error || 'Verification failed. Please try again.');
                onVerifyRef.current(false);
                if (widgetIdRef.current !== null) {
                  window.grecaptcha?.reset(widgetIdRef.current);
                }
              }
            } catch {
              setLocalError('Network error verifying reCAPTCHA. Please try again.');
              onVerifyRef.current(false);
              if (widgetIdRef.current !== null) {
                window.grecaptcha?.reset(widgetIdRef.current);
              }
            } finally {
              setVerifying(false);
            }
          },
          'expired-callback': () => {
            setLocalError('reCAPTCHA expired. Please verify again.');
            onVerifyRef.current(false);
          },
          'error-callback': () => {
            setLocalError('reCAPTCHA failed to load. Please try again.');
            onVerifyRef.current(false);
          },
        });
      } catch {
        // Ignore if already rendered during concurrent mount
      }
    };

    const tryInit = () => {
      if (window.grecaptcha?.ready) {
        window.grecaptcha.ready(renderWidget);
        return true;
      }
      if (window.grecaptcha?.render) {
        renderWidget();
        return true;
      }
      return false;
    };

    if (!document.getElementById(RECAPTCHA_SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = RECAPTCHA_SCRIPT_ID;
      script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    if (!tryInit()) {
      pollTimer = setInterval(() => {
        if (tryInit() && pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      }, 150);
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      widgetIdRef.current = null;
    };
  }, []);

  const displayError = error || localError;

  return (
    <div style={{ marginBottom: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        ref={containerRef}
        style={{
          minHeight: '78px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      />

      {verifying && (
        <div style={{ color: '#0284c7', fontSize: '0.8rem', marginTop: '6px', fontWeight: 600 }}>
          <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '5px' }}></i>
          Verifying security token...
        </div>
      )}

      {displayError && (
        <div style={{ color: '#dc2626', fontSize: '0.78rem', marginTop: '6px', fontWeight: 500, textAlign: 'center' }}>
          <i className="fa-solid fa-circle-exclamation" style={{ marginRight: '4px' }}></i>
          {displayError}
        </div>
      )}
    </div>
  );
}
