import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { ANONYMOUS_NEXORA_SESSION } from "@/app/lib/auth/nexoraPrincipal";
import { ExecutiveContextBar } from "./ExecutiveContextBar";

const context = {
  company: "Nexora Test Company",
  model: "Executive",
  pack: "Overview",
  lens: "week" as const,
  theme: "night" as const,
  liveStatus: "Local",
  liveStatusKind: "local" as const,
};

test("A01-A03 the compact header renders one Nexora mark and no empty placeholder", () => {
  const html = renderToStaticMarkup(
    <ExecutiveContextBar
      context={context}
      onThemeChange={() => undefined}
      compact
      onSelectPeriod={() => undefined}
      profile={ANONYMOUS_NEXORA_SESSION}
    />,
  );
  assert.equal(html.match(/data-testid="executive-context-bar"/g)?.length, 1);
  assert.match(html, /data-testid="nexora-brand-mark"/);
  assert.match(html, /<polygon /);
  assert.match(html, /data-testid="nexora-wordmark"/);
  assert.doesNotMatch(html, /data-testid="nexora-brand-placeholder"/);
  assert.match(html, /This week/);
  assert.match(html, /Today/);
  assert.match(html, /This month/);
  assert.match(html, /This year/);
  assert.doesNotMatch(html, /This quarter|Custom period/);
  assert.match(html, /Data is stored in this browser/);
  assert.match(html, /No signed-in profile/);
  assert.doesNotMatch(html, />BA</);
});

test("C06 an authenticated display name is shown and is not invented", () => {
  const html = renderToStaticMarkup(
    <ExecutiveContextBar
      context={context}
      onThemeChange={() => undefined}
      compact
      onSelectPeriod={() => undefined}
      profile={{
        authenticated: true,
        userId: "user-1",
        displayLabel: "Mina Rahimi",
        name: "Mina Rahimi",
        email: null,
        image: null,
        provider: "github",
      }}
    />,
  );
  assert.match(html, /Mina Rahimi/);
  assert.match(html, />MR</);
});
