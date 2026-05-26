import { useEffect, useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useStore } from '../store';

type Mode = 'sms' | 'password';
type Stage = 'phone' | 'code' | 'username';

const COMMON_DIAL_CODES: { code: string; label: string }[] = [
  { code: '+1', label: '🇺🇸 +1 USA / Canada' },
  { code: '+7', label: '🇷🇺 +7 Россия / Казахстан' },
  { code: '+44', label: '🇬🇧 +44 United Kingdom' },
  { code: '+49', label: '🇩🇪 +49 Germany' },
  { code: '+33', label: '🇫🇷 +33 France' },
  { code: '+39', label: '🇮🇹 +39 Italy' },
  { code: '+34', label: '🇪🇸 +34 Spain' },
  { code: '+380', label: '🇺🇦 +380 Ukraine' },
  { code: '+375', label: '🇧🇾 +375 Belarus' },
  { code: '+90', label: '🇹🇷 +90 Türkiye' },
  { code: '+86', label: '🇨🇳 +86 China' },
  { code: '+81', label: '🇯🇵 +81 Japan' },
  { code: '+82', label: '🇰🇷 +82 South Korea' },
  { code: '+91', label: '🇮🇳 +91 India' },
  { code: '+55', label: '🇧🇷 +55 Brazil' },
  { code: '+52', label: '🇲🇽 +52 Mexico' },
  { code: '+972', label: '🇮🇱 +972 Israel' },
  { code: '+971', label: '🇦🇪 +971 UAE' },
  { code: '+966', label: '🇸🇦 +966 Saudi Arabia' },
];

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>('sms');
  const [stage, setStage] = useState<Stage>('phone');
  const [dialCode, setDialCode] = useState('+7');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [code, setCode] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [provider, setProvider] = useState<string>('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [passwordMode, setPasswordMode] = useState<'login' | 'register'>('login');

  const setAuth = useStore((s) => s.setAuth);
  const navigate = useNavigate();

  // Load server config so we can show "demo mode" hint when console SMS is on.
  useEffect(() => {
    api
      .config()
      .then((cfg) => setProvider(cfg.smsProvider))
      .catch(() => undefined);
  }, []);

  // Countdown for resend.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  const phoneFull = `${dialCode}${phoneLocal.replace(/[^0-9]/g, '')}`;

  const requestCode = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (phoneLocal.replace(/[^0-9]/g, '').length < 4) {
      setError('Введите номер телефона');
      return;
    }
    setLoading(true);
    try {
      const res = await api.smsStart(phoneFull);
      setProvider(res.provider);
      if (res.devCode) setDevCode(res.devCode);
      setStage('code');
      setResendIn(60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown error');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (code.length < 4) {
      setError('Код состоит из 6 цифр');
      return;
    }
    setLoading(true);
    try {
      const res = await api.smsVerify(phoneFull, code);
      setAuth(res.token, res.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown error');
    } finally {
      setLoading(false);
    }
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result =
        passwordMode === 'login'
          ? await api.login(username.trim(), password)
          : await api.register(username.trim(), password, displayName.trim() || username.trim());
      setAuth(result.token, result.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex h-full w-full items-center justify-center px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),16px)] sm:px-6"
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', damping: 22, stiffness: 200 }}
        className="glass relative w-full max-w-md rounded-[28px] p-6 sm:p-8"
      >
        <div className="mb-6 flex flex-col items-center gap-3 sm:mb-7">
          <motion.div
            initial={{ rotate: -8, scale: 0.9 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 180 }}
            className="relative flex h-16 w-16 items-center justify-center rounded-[18px]"
            style={{
              background: 'linear-gradient(135deg,#7C5CFF 0%,#5B7BFF 45%,#22D3EE 100%)',
              boxShadow:
                '0 10px 40px rgba(124,92,255,0.6), inset 0 1px 0 rgba(255,255,255,0.4)',
            }}
          >
            <svg viewBox="0 0 64 64" className="h-9 w-9 text-white" fill="currentColor">
              <path d="M14 32 L50 18 L44 48 L30 40 L24 46 L26 36 Z" opacity="0.95" />
            </svg>
          </motion.div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Aurora</h1>
          <p className="text-center text-sm text-white/60">
            {mode === 'sms'
              ? stage === 'phone'
                ? 'Введите номер — мы пришлём код по SMS.'
                : 'Введите 6-значный код из SMS.'
              : passwordMode === 'login'
              ? 'Вход через имя пользователя.'
              : 'Создайте новый аккаунт.'}
          </p>
        </div>

        {/* Mode tabs */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-white/5 p-1 text-sm">
          {(['sms', 'password'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
                setStage('phone');
                setDevCode(null);
              }}
              className={`relative rounded-xl px-3 py-2 font-medium transition ${
                mode === m
                  ? 'text-white shadow-glow'
                  : 'text-white/55 hover:text-white/80'
              }`}
              style={
                mode === m
                  ? {
                      background:
                        'linear-gradient(135deg,#7C5CFF 0%,#5B7BFF 50%,#22D3EE 100%)',
                    }
                  : undefined
              }
            >
              {m === 'sms' ? 'По SMS' : 'Username'}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {mode === 'sms' && stage === 'phone' && (
            <motion.form
              key="phone"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2 }}
              onSubmit={requestCode}
              className="flex flex-col gap-3"
            >
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium uppercase tracking-wider text-white/45">
                  Страна
                </span>
                <select
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  className="glass-soft rounded-xl px-4 py-3 text-sm text-white transition focus:border-accent/60"
                >
                  {COMMON_DIAL_CODES.map((opt) => (
                    <option key={opt.code} value={opt.code} className="bg-[#1b1830]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium uppercase tracking-wider text-white/45">
                  Номер телефона
                </span>
                <div className="flex gap-2">
                  <input
                    value={dialCode}
                    onChange={(e) => setDialCode(e.target.value.replace(/[^+0-9]/g, ''))}
                    className="glass-soft w-20 rounded-xl px-3 py-3 text-center text-sm text-white"
                  />
                  <input
                    value={phoneLocal}
                    onChange={(e) => setPhoneLocal(e.target.value)}
                    inputMode="tel"
                    placeholder="999 123 45 67"
                    autoComplete="tel-national"
                    className="glass-soft flex-1 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 transition focus:border-accent/60"
                  />
                </div>
              </label>
              {provider === 'console' && (
                <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-100">
                  Сервер работает в demo-режиме SMS (provider=console). Код будет показан здесь
                  после запроса — реальные SMS не отправляются, пока не настроишь Twilio / SMS.ru.
                </p>
              )}
              {renderError(error)}
              <SubmitBtn loading={loading} disabled={!phoneLocal}>
                Получить код
              </SubmitBtn>
            </motion.form>
          )}

          {mode === 'sms' && stage === 'code' && (
            <motion.form
              key="code"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2 }}
              onSubmit={verifyCode}
              className="flex flex-col gap-3"
            >
              <p className="text-sm text-white/65">
                Код отправлен на <span className="font-semibold">{phoneFull}</span>.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setStage('phone');
                    setCode('');
                    setDevCode(null);
                  }}
                  className="text-accent-light hover:text-white"
                >
                  Изменить
                </button>
              </p>
              <CodeInput value={code} onChange={setCode} />
              {devCode && (
                <p className="rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-100">
                  <span className="font-semibold">Dev-код:</span> {devCode}
                </p>
              )}
              {renderError(error)}
              <div className="flex items-center justify-between text-xs text-white/55">
                <span>
                  {resendIn > 0
                    ? `Повторно отправить через ${resendIn} с`
                    : 'Код не пришёл?'}
                </span>
                <button
                  type="button"
                  disabled={resendIn > 0 || loading}
                  onClick={() => requestCode()}
                  className="font-semibold text-accent-light hover:text-white disabled:text-white/30"
                >
                  Отправить ещё раз
                </button>
              </div>
              <SubmitBtn loading={loading} disabled={code.length < 4}>
                Войти
              </SubmitBtn>
            </motion.form>
          )}

          {mode === 'password' && (
            <motion.form
              key="password"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2 }}
              onSubmit={submitPassword}
              className="flex flex-col gap-3"
            >
              <Field
                label="Username"
                value={username}
                onChange={setUsername}
                placeholder="alice"
                autoComplete="username"
              />
              <AnimatePresence initial={false}>
                {passwordMode === 'register' && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                    className="overflow-hidden"
                  >
                    <Field
                      label="Display name"
                      value={displayName}
                      onChange={setDisplayName}
                      placeholder="Alice"
                      autoComplete="name"
                    />
                  </motion.div>
                )}
              </AnimatePresence>
              <Field
                label="Password"
                value={password}
                onChange={setPassword}
                placeholder="••••••"
                type="password"
                autoComplete={passwordMode === 'login' ? 'current-password' : 'new-password'}
              />
              {renderError(error)}
              <SubmitBtn loading={loading} disabled={!username || !password}>
                {passwordMode === 'login' ? 'Sign in' : 'Create account'}
              </SubmitBtn>
              <button
                type="button"
                onClick={() => {
                  setPasswordMode((m) => (m === 'login' ? 'register' : 'login'));
                  setError(null);
                }}
                className="mt-1 self-center text-sm text-white/55 hover:text-white"
              >
                {passwordMode === 'login'
                  ? 'Нет аккаунта? Зарегистрироваться'
                  : 'Уже есть аккаунт? Войти'}
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function renderError(error: string | null) {
  return (
    <AnimatePresence>
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-sm text-rose-100"
        >
          {error}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}

function Field({ label, value, onChange, placeholder, type = 'text', autoComplete }: FieldProps) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-wider text-white/45">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        type={type}
        autoComplete={autoComplete}
        className="glass-soft rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 transition focus:border-accent/60"
      />
    </label>
  );
}

function SubmitBtn({
  children,
  loading,
  disabled,
}: {
  children: React.ReactNode;
  loading: boolean;
  disabled?: boolean;
}) {
  return (
    <motion.button
      type="submit"
      disabled={loading || disabled}
      whileTap={{ scale: 0.98 }}
      className="relative mt-2 overflow-hidden rounded-2xl px-5 py-3 font-semibold text-white shadow-glow transition disabled:opacity-50"
      style={{
        background: 'linear-gradient(135deg,#7C5CFF 0%,#5B7BFF 50%,#22D3EE 100%)',
      }}
    >
      <span className="relative z-10">{loading ? '…' : children}</span>
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 opacity-0 transition hover:opacity-100" />
    </motion.button>
  );
}

function CodeInput({
  value,
  onChange,
  length = 6,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
}) {
  const chars = value.padEnd(length, ' ').slice(0, length).split('');
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium uppercase tracking-wider text-white/45">Код из SMS</span>
      <div className="relative">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, '').slice(0, length))}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          className="absolute inset-0 z-10 w-full rounded-xl bg-transparent text-transparent caret-transparent outline-none"
        />
        <div className="pointer-events-none relative z-0 grid grid-cols-6 gap-2">
          {chars.map((c, i) => (
            <div
              key={i}
              className={`glass-soft flex h-12 items-center justify-center rounded-xl text-2xl font-bold ${
                c.trim() ? 'text-white' : 'text-white/20'
              } ${i === value.length ? 'ring-2 ring-accent/70' : ''}`}
            >
              {c.trim() || '•'}
            </div>
          ))}
        </div>
      </div>
    </label>
  );
}
