import { useState } from "react";
import { LOCALES, type Locale } from "../shared/types";
import { currencies } from "../shared/usage";
import {
  benchmark,
  defaultPolicy,
  modes,
  samples,
  stats,
  type Policy,
} from "../shared/routing";
import { translate } from "./i18n";
import { studioText } from "./studio-i18n";
import { inProgress, type StudioProps } from "./ComparePage";
const strings = {
  title:
    "智能路由与性能测试|智慧路由與效能測試|Routing & benchmarks|ルーティング・性能テスト|라우팅 및 성능 테스트|Enrutamiento y pruebas|Routage et tests|Routing und Leistungstest",
  balanced: "均衡|均衡|Balanced|バランス|균형|Equilibrado|Équilibré|Ausgewogen",
  quality: "质量优先|品質優先|Quality|品質|품질|Calidad|Qualité|Qualität",
  fast: "速度优先|速度優先|Speed|速度|속도|Velocidad|Vitesse|Tempo",
  cheap:
    "低成本优先|低成本優先|Lower cost|低コスト|저비용|Menor coste|Coût réduit|Günstig",
  local:
    "本机优先|本機優先|Prefer local|ローカル優先|로컬 우선|Preferir local|Préférer local|Lokal bevorzugen",
  cap: "每轮请求上限|每輪請求上限|Calls per turn|リクエスト上限|요청 한도|Llamadas por turno|Appels par tour|Anfragen pro Runde",
  budget:
    "每轮费用预警与拦截|每輪費用預警與攔截|Soft budget per turn|予算目安|회차별 예산|Presupuesto orientativo|Budget indicatif|Richtbudget",
  caution:
    "全局设置，下一轮生效。0 不限。历史均价仅供预估，首笔未知仍可发送，单笔可能超额。|全域設定，下輪生效。0 不限。未知首筆仍可傳送，可能超支。|Global, from next turn. 0 = off. First unknown charge allowed; estimates may overrun.|全体設定。次回から。0 無制限。初回不明でも送信、超過あり。|전체 설정, 다음 회차부터. 0 무제한. 첫 비용 미상 허용, 초과 가능.|Global, desde el próximo turno. 0 sin límite. Primer coste desconocido permitido. Puede excederse.|Global dès le prochain tour. 0 illimité. Premier coût inconnu permis, dépassement possible.|Global ab nächster Runde. 0 unbegrenzt. Erste unbekannte Kosten erlaubt, Überschreitung möglich.",
  test: "运行测试（可能收费）|執行測試（可能收費）|Run test (may cost money)|テスト（有料の場合あり）|테스트 (요금 발생 가능)|Probar (posible coste)|Tester (frais possibles)|Test (evtl. kostenpflichtig)",
  pass: "测试答对 / 总数|測試答對 / 總數|Correct / tests|正答 / テスト|정답 / 테스트|Aciertos / pruebas|Réussites / tests|Richtig / Tests",
};
export const routeLabel = (l: Locale, k: keyof typeof strings) =>
  strings[k].split("|")[LOCALES.indexOf(l)];
export function RoutingPanel({
  studio: s,
  policy = defaultPolicy,
  save,
}: {
  studio: StudioProps;
  policy?: Policy;
  save: (p: Policy) => Promise<void>;
}) {
  const [p, set] = useState(policy);
  const [busy, lock] = useState(false);
  const [ids, track] = useState<string[]>([]);
  const api = window.leenflow;
  const history = samples(s.tasks, s);
  const t = (k: keyof typeof strings) => routeLabel(s.locale, k);
  async function act(fn: () => Promise<void>) {
    lock(true);
    try {
      await fn();
    } catch (e) {
      s.onError(e);
    } finally {
      lock(false);
    }
  }
  const available = s.providers.filter(
    (m) => m.enabled && (!s.localOnly || m.local),
  );
  return (
    <section className="studio-sheet routing-panel">
      <h2>{t("title")}</h2>
      <form
        className="flow-actions"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            await save(p);
            s.onNotice(translate(s.locale, "saved"));
          });
        }}
      >
        <select
          data-strategy
          aria-label={t("title")}
          value={p.strategy}
          onChange={(e) =>
            set({ ...p, strategy: e.target.value as Policy["strategy"] })
          }
        >
          {modes.map((k) => (
            <option key={k} value={k}>
              {t(k)}
            </option>
          ))}
        </select>
        <label>
          {t("cap")}{" "}
          <input
            style={{ width: 70 }}
            type="number"
            min="0"
            max="100"
            required
            value={p.calls}
            onChange={(e) => set({ ...p, calls: Number(e.target.value) })}
          />
        </label>
        <label>
          {t("budget")}{" "}
          <input
            style={{ width: 95 }}
            type="number"
            min="0"
            step="any"
            required
            value={p.limit}
            onChange={(e) => set({ ...p, limit: Number(e.target.value) })}
          />
        </label>
        <select
          value={p.currency}
          aria-label={studioText(s.locale, "currency")}
          onChange={(e) =>
            set({ ...p, currency: e.target.value as Policy["currency"] })
          }
        >
          {currencies.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button disabled={busy || !api}>{translate(s.locale, "save")}</button>
      </form>
      <small>{t("caution")}</small>
      <p>{benchmark}</p>
      {available.map((m) => {
        const v = stats(m, history, p.currency);
        const task = s.tasks.find(
          (task) =>
            ids.includes(task.id) &&
            task.steps[0].providerId === m.id &&
            inProgress(task.status),
        );
        return (
          <article key={m.id} className="studio-row">
            <div>
              <strong>
                {m.name} · {m.model}
              </strong>
              <small style={{ display: "block", overflowWrap: "anywhere" }}>
                {m.baseUrl}
              </small>
              <small>
                {t("pass")} {v.passed}/{v.tests} · ✓ {v.ok}/{v.count} ·{" "}
                {v.latency ?? "—"} ms · {p.currency} {v.cost?.toFixed(6) ?? "—"}
              </small>
            </div>
            {task ? (
              <button onClick={() => void act(() => api!.cancelTask(task.id))}>
                {translate(s.locale, "cancel")}
              </button>
            ) : (
              <button
                data-benchmark
                disabled={busy || !api}
                onClick={() =>
                  void act(async () => {
                    const next = await api!.createTask({
                      workspaceId: s.workspaceId,
                      projectId: s.projectId,
                      locale: s.locale,
                      prompt: benchmark,
                      localOnly: s.localOnly,
                      mode: "confirm",
                      preferredProviderId: m.id,
                    });
                    await api!.startTask(next.id);
                    track([...ids, next.id]);
                    s.onOpen(next);
                  })
                }
              >
                {t("test")}
              </button>
            )}
          </article>
        );
      })}
      {!available.length && (
        <button onClick={s.onModels}>{translate(s.locale, "models")}</button>
      )}
    </section>
  );
}
