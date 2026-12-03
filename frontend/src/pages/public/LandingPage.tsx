import { Check, ShieldCheck, Users, Vote } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from '../../components/common/UI';
import { AmanVoteLogo } from '../../components/AmanVoteLogo';

export function LandingPage() {
  return (
    <div className="public-site" dir="rtl">
      <header className="public-nav">
        <Brand />
        <nav aria-label="التنقل العام">
          <a href="#about">عن المنصة</a>
          <a href="#how">كيف تعمل؟</a>
          <a href="#privacy">الخصوصية</a>
        </nav>
        <Link className="action outline" to="/login">
          تسجيل الدخول
        </Link>
      </header>
      <main>
        <section className="public-hero">
          <div>
            <AmanVoteLogo size="lg" />
            <span className="eyebrow">مشاركة أسهل. إدارة أوضح.</span>
            <h1>أمان فوت</h1>
            <h2>
              صوتك يصنع الفرق،
              <br />
              ونحن نحمي خصوصيته.
            </h2>
            <p className="public-tagline">صوتك أمانة، وخصوصيتك حق.</p>
            <p>
              منصة إلكترونية لإدارة انتخابات المؤسسات، من إعداد الانتخابات إلى عرض النتائج
              الإجمالية.
            </p>
            <div className="public-actions">
              <Link className="action" to="/login">
                تسجيل الدخول
              </Link>
              <a className="action outline" href="#contact">
                انضم بمنظمتك
              </a>
            </div>
          </div>
          <div className="public-ballot" aria-hidden="true">
            <div className="ballot-seal">
              <ShieldCheck size={42} />
            </div>
            <div className="ballot-paper">
              <Vote size={35} />
              <strong>
                صوت واحد.
                <br />
                أثر يستمر.
              </strong>
              <div>
                <span /> <Check size={24} />
              </div>
              <div>
                <span />
                <i />
              </div>
              <div>
                <span />
                <i />
              </div>
            </div>
            <div className="ballot-base" />
            <span className="ballot-caption">اختيارك لك، والمستقبل للجميع.</span>
          </div>
        </section>
        <section id="about" className="public-section">
          <span className="eyebrow">لماذا أمان فوت؟</span>
          <h2>انتخابات منظمة، بعيدًا عن تعقيد الإجراءات</h2>
          <p>
            بدل تشتيت القوائم ومتابعة المشاركة يدويًا، تجمع المنصة إعداد الانتخابات والمرشحين
            والناخبين ومتابعة المشاركة في تجربة واحدة واضحة.
          </p>
        </section>
        <section id="how" className="public-section">
          <h2>انتخابات مؤسستك، بخطوات واضحة</h2>
          <p>
            يُعدّ مسؤول المؤسسة الانتخابات ويضيف المرشحين والناخبين. يسجّل الناخب الدخول ويتحقق عبر
            رسالة SMS، ثم يختار مرشحًا ويؤكد صوته.
          </p>
        </section>
        <section className="public-section audience-section">
          <h2>للشركات والجاليات والاتحادات</h2>
          <p>خدمة مدفوعة للشركات، ومجانية للجاليات والاتحادات. التصويت مجاني للناخبين.</p>
          <div className="audience-types">
            <span>
              <Users /> الشركات
            </span>
            <span>
              <Users /> الجاليات
            </span>
            <span>
              <Users /> الاتحادات
            </span>
          </div>
        </section>
        <section id="privacy" className="public-section">
          <h2>الخصوصية في تجربة التصويت</h2>
          <p>
            يتابع المسؤول المشاركة دون معرفة اختيار كل ناخب. تظهر النتائج الإجمالية بعد إغلاق
            الانتخابات.
          </p>
        </section>
        <section id="contact" className="public-section contact-section">
          <h2>انضم بمنظمتك</h2>
          <p>
            للانضمام أو المساعدة، تواصل مع الجهة المسؤولة عن تشغيل المنصة. حسابات الناخبين ينشئها
            مسؤول المؤسسة.
          </p>
        </section>
      </main>
      <footer className="public-footer">
        <Brand variant="light" />
        <span>إدارة انتخابات المؤسسات</span>
        <span>© {new Date().getFullYear()}</span>
      </footer>
    </div>
  );
}
