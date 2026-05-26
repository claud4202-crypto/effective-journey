import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getSocket } from '../socket';

/**
 * Aurora requires a live connection to the server in order to be useful — chats
 * are realtime, messages persist server-side, etc. This banner surfaces both
 * `navigator.onLine` changes and socket-level disconnects so the user always
 * knows whether the app can actually deliver messages right now.
 */
export default function ConnectionBanner() {
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [socketConnected, setSocketConnected] = useState<boolean>(true);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const s = getSocket();
      setSocketConnected(s ? s.connected : false);
    }, 1500);
    return () => window.clearInterval(interval);
  }, []);

  const offline = !online;
  const disconnected = online && !socketConnected;
  const visible = offline || disconnected;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-none fixed left-1/2 z-50 -translate-x-1/2"
          style={{
            top: 'max(env(safe-area-inset-top), 12px)',
          }}
        >
          <div
            className={`pointer-events-auto flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium shadow-glass backdrop-blur-xl ${
              offline
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-100'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-100'
            }`}
          >
            <span
              className={`inline-block h-2 w-2 animate-pulse rounded-full ${
                offline ? 'bg-rose-300' : 'bg-amber-300'
              }`}
            />
            {offline
              ? 'Нет интернета — Aurora работает только онлайн'
              : 'Переподключение к серверу…'}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
