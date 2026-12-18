"use client";

import { AppHeader } from "@/components/AppHeader";
import { GUIDE } from "@/lib/i18n/guide";
import { useMonitorText } from "@/lib/i18n/monitor";

/** What every number on the event screens means (Thai / English, follows Settings). */
export function GuideView() {
  const { t, lang } = useMonitorText();
  return (
    <div className="space-y-6">
      <AppHeader back="/monitor" title={t.guideTitle} />
      {GUIDE[lang].map((s) => (
        <section key={s.title} className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground">{s.title}</h2>
          <dl className="space-y-4">
            {s.terms.map((x) => (
              <div key={x.id} id={x.id} className="scroll-mt-20">
                <dt className="font-semibold">{x.term}</dt>
                <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{x.body}</dd>
                {x.use && (
                  <dd className="mt-1 text-sm leading-relaxed">
                    <span className="font-semibold text-primary">{t.guideUse}</span> {x.use}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
