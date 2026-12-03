import { Globe } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

export function LanguageSwitch({ light = false, label }: { light?: boolean; label?: string }) {
  const { t, lang, toggle } = useI18n();
  return (
    <button
      type="button"
      className={`language-switch${light ? ' language-switch-light' : ''}`}
      onClick={toggle}
      aria-label={label ?? t('switchLanguage')}
      lang={lang === 'ar' ? 'en' : 'ar'}
      dir="ltr"
    >
      <span>
        <Globe size={16} aria-hidden="true" />
        {t('otherLanguage')}
      </span>
    </button>
  );
}
