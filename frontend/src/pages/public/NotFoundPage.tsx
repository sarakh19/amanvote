import { useI18n } from '../../i18n/I18nContext';
import { Link } from 'react-router-dom';
import { LanguageSwitch } from '../../components/LanguageSwitch';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-6 px-6 text-center">
      <LanguageSwitch />
      <h1 className="text-heading-sm font-bold">{t('pageNotFound')}</h1>
      <Link to="/" className="text-voter font-semibold text-secondary underline">
        {t('returnToTheHomePage')}
      </Link>
    </main>
  );
}
