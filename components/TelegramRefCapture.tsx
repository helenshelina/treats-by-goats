'use client';

import { useEffect } from 'react';

export default function TelegramRefCapture() {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref) window.sessionStorage.setItem('tg_ref', ref);
  }, []);

  return null;
}
