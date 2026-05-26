/**
 * SMS provider abstraction.
 *
 * The server uses this to deliver verification codes to phones. Three built-in
 * providers are wired in:
 *
 *  - `console`  (default in dev): writes the code to stdout and returns
 *               { devCode } so that local tests can read the code back via the
 *               dev endpoint instead of paying for SMS.
 *  - `twilio`   : POSTs to Twilio's REST API. Requires
 *                 TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM env vars.
 *  - `smsru`    : SMS.ru (popular for Russian numbers). Requires SMSRU_API_KEY.
 *
 * Select the active provider via the SMS_PROVIDER env var. Default = 'console'.
 *
 * Adding a new provider only needs an entry in `providers` below.
 */

export interface SmsSendResult {
  ok: boolean;
  /** Only returned when the provider is `console` so dev clients can show/read the code. */
  devCode?: string;
  /** Provider-specific message id, if available. */
  messageId?: string;
  error?: string;
}

export interface SmsProvider {
  name: string;
  send(phone: string, message: string, opts?: { code?: string }): Promise<SmsSendResult>;
}

const consoleProvider: SmsProvider = {
  name: 'console',
  async send(phone, message, opts) {
    // eslint-disable-next-line no-console
    console.log(`\n========================================`);
    // eslint-disable-next-line no-console
    console.log(`[sms:console] -> ${phone}`);
    // eslint-disable-next-line no-console
    console.log(`[sms:console] ${message}`);
    // eslint-disable-next-line no-console
    console.log(`========================================\n`);
    return { ok: true, devCode: opts?.code };
  },
};

const twilioProvider: SmsProvider = {
  name: 'twilio',
  async send(phone, message) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM;
    if (!sid || !token || !from) {
      return { ok: false, error: 'TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM not set' };
    }
    const params = new URLSearchParams({ To: phone, From: from, Body: message });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    if (!res.ok) {
      let detail = `${res.status}`;
      try {
        const body = (await res.json()) as { message?: string };
        if (body?.message) detail = body.message;
      } catch {
        /* ignore */
      }
      return { ok: false, error: `twilio: ${detail}` };
    }
    const body = (await res.json()) as { sid?: string };
    return { ok: true, messageId: body.sid };
  },
};

const smsruProvider: SmsProvider = {
  name: 'smsru',
  async send(phone, message) {
    const apiKey = process.env.SMSRU_API_KEY;
    if (!apiKey) return { ok: false, error: 'SMSRU_API_KEY not set' };
    // SMS.ru uses E.164 numbers without the leading `+`.
    const to = phone.replace(/^\+/, '');
    const params = new URLSearchParams({
      api_id: apiKey,
      to,
      msg: message,
      json: '1',
    });
    const res = await fetch(`https://sms.ru/sms/send?${params.toString()}`);
    if (!res.ok) return { ok: false, error: `smsru: HTTP ${res.status}` };
    const body = (await res.json()) as {
      status?: string;
      status_text?: string;
      sms?: Record<string, { sms_id?: string; status_code?: number; status_text?: string }>;
    };
    if (body.status !== 'OK') return { ok: false, error: `smsru: ${body.status_text ?? 'unknown'}` };
    const entry = body.sms?.[to];
    return { ok: true, messageId: entry?.sms_id };
  },
};

const providers: Record<string, SmsProvider> = {
  console: consoleProvider,
  twilio: twilioProvider,
  smsru: smsruProvider,
};

function activeProvider(): SmsProvider {
  const name = (process.env.SMS_PROVIDER ?? 'console').toLowerCase();
  return providers[name] ?? consoleProvider;
}

export function activeProviderName(): string {
  return activeProvider().name;
}

/**
 * Send a 6-digit verification code to a phone number.
 *
 * Returns the raw provider result. When using the `console` provider, the code
 * is also returned via {@link SmsSendResult.devCode} so that the client can
 * display it in dev mode.
 */
export async function sendVerificationCode(phone: string, code: string): Promise<SmsSendResult> {
  const provider = activeProvider();
  const appName = process.env.APP_NAME || 'Aurora';
  const message = `${appName}: your code is ${code}. It expires in 10 minutes. Do not share it.`;
  return provider.send(phone, message, { code });
}

/**
 * Normalise a phone number to a canonical E.164-ish form: `+` followed by digits.
 * Returns `null` if the phone does not contain enough digits.
 */
export function normalizePhone(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits.length < 6 || digits.length > 15) return null;
  return `+${digits}`;
}

/** Generate a fresh 6-digit code (zero-padded). */
export function generateCode(): string {
  // Use crypto for unbiased randomness.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { randomInt } = require('node:crypto') as typeof import('node:crypto');
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}
