import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-heading-sm font-bold">الصفحة غير موجودة</h1>
      <Link to="/" className="text-voter font-semibold text-secondary underline">
        العودة إلى الصفحة الرئيسية
      </Link>
    </main>
  );
}
