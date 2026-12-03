import { useEffect, useState } from 'react';
import { message } from '../services/platform';
import { locale } from '../i18n/I18nContext';
export function useResource<T>(load: () => Promise<T>, dependencies: unknown[] = []) {
  const key = JSON.stringify(dependencies);
  const [activeKey, setActiveKey] = useState(key);
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setActiveKey(key);
    setData(undefined);
    setError('');
    load()
      .then((value) => {
        if (live) setData(value);
      })
      .catch((error) => {
        if (live) setError(message(error));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
    // Callers explicitly identify the resource key; loader closures change every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, version]);
  return {
    data: activeKey === key ? data : undefined,
    error: activeKey === key ? error : '',
    loading: loading || activeKey !== key,
    reload: () => setVersion((value) => value + 1),
  };
}
export function date(value: string, timezone = 'Asia/Riyadh') {
  return new Intl.DateTimeFormat(locale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(new Date(value));
}
