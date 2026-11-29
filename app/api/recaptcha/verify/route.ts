import { NextResponse } from 'next/server';

const DEFAULT_TEST_SECRET_KEY = '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const token = typeof body?.token === 'string' ? body.token.trim() : '';

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Missing reCAPTCHA token.' },
        { status: 400 }
      );
    }

    const secretKey = process.env.RECAPTCHA_SECRET_KEY || DEFAULT_TEST_SECRET_KEY;

    const params = new URLSearchParams();
    params.append('secret', secretKey);
    params.append('response', token);

    const verifyRes = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    const data = await verifyRes.json();

    if (!data?.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'reCAPTCHA verification failed. Please try again.',
          codes: data?.['error-codes'] ?? [],
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('reCAPTCHA verification error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to verify reCAPTCHA.' },
      { status: 500 }
    );
  }
}
