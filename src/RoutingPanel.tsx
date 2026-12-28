import { useState } from "react";
import { LOCALES, type Locale } from "../shared/types";
import { currencies } from "../shared/usage";
import { probes, probeKeys, fingerprint, type Probe } from '../shared/benchmarks';
import {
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
  daily:'每日预算|每日預算|Daily budget|日予算|일 예산|Presupuesto diario|Budget quotidien|Tagesbudget',
  monthly:'每月预算|每月預算|Monthly budget|月予算|월 예산|Presupuesto mensual|Budget mensuel|Monatsbudget',
  periods:'开启后跨项目按本机自然日/月累计，金额独立于聊天明文保存。费用未知或币种不符时暂停。|啟用後按本機日/月跨專案累計，費用另存，未知或幣別不符暫停。|Local day/month from activation, across projects. Costs saved separately; unknown or mixed charges block calls.|有効時は全プロジェクトで日/月別記録。不明・異通貨は停止。|활성화 후 모든 프로젝트의 일/월 비용 별도 저장. 미상·다른 통화는 중지.|Desde activación, gasto local diario/mensual global. Se bloquean cargos desconocidos u otra moneda.|Coûts globaux par jour/mois local dès activation. Frais inconnus ou devise différente : arrêt.|Ab Aktivierung globale Tages-/Monatskosten lokal gespeichert. Unbekannte oder fremde Währung stoppt Aufrufe.',
  context:'上下文 Token（0 未知）|上下文 Token（0 未知）|Context tokens (0 unknown)|文脈長（0 不明）|컨텍스트 (0 미상)|Contexto (0 desconocido)|Contexte (0 inconnu)|Kontext (0 unbekannt)',
  vision:'优先用于图片相关需求（只发文本）|圖片相關需求優先（只發文字）|Prefer for image-related prompts (text only)|画像関連の質問で優先（文のみ）|이미지 관련 질문 우선 (텍스트만)|Preferir para consultas de imágenes (solo texto)|Préférer pour les questions sur les images (texte seul)|Für Bildfragen bevorzugen (nur Text)',
  value:'实测性价比排名|實測性價比排名|Measured value ranking|費用対効果順位|가성비 순위|Clasificación por valor|Rapport qualité-prix|Preis-Leistung',
  general:'算术|算術|Arithmetic|算術|산술|Aritmética|Calcul|Rechnen',
  analysis:'推理|推理|Reasoning|推論|추론|Razonamiento|Raisonnement|Logik',
  coding:'编程|程式|Coding|コード|코딩|Programación|Programmation|Code',
  writing:'写作约束|寫作限制|Writing constraints|作文条件|글쓰기 조건|Escritura|Rédaction|Schreibvorgaben',
  batch:'批量创建待确认测试（每模型一次）|批次建立待確認測試（每模型一次）|Queue tests for approval (one each)|一括テスト（個別承認）|일괄 테스트 (개별 승인)|Pruebas con aprobación individual|Tests avec accord individuel|Tests einzeln freigeben',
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
  const [probe, setProbe] = useState<Probe>('general');
  const benchmark=probes[probe].prompt;
  const [picked, pick]=useState<string[]>([]);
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
  const ranking=available.flatMap(m=>{
    const v=stats(m,history,p.currency);
    if(!v.tests||v.cost===undefined)return [];
    return [{id:m.id,score:v.passed===0?0:(v.passed/v.tests)/Math.max(1e-12,v.cost)}];
  }).sort((a,b)=>b.score-a.score);
  async function enqueue(models:typeof available){
    const next=[];
    for(const m of models){
      const task=await api!.createTask({workspaceId:s.workspaceId,projectId:s.projectId,locale:s.locale,prompt:benchmark,localOnly:s.localOnly,mode:'confirm',preferredProviderId:m.id});
      await api!.startTask(task.id);
      next.push(task);
      track(old=>[...old,task.id]);
    }
    pick([]);
    if(next.length)s.onOpen(next[0]);
  }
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
        {(['daily','monthly'] as const).map(k=><label key={k}>{t(k)} <input style={{width:90}} type="number" data-period={k} min="0" step="any" required value={p[k]??0} onChange={e=>set({...p,[k]:Number(e.target.value)})}/></label>)}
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
      <small>{t("caution")} {t('periods')}</small>
      <div className="flow-actions">
        <select data-probe aria-label={t('title')} value={probe} onChange={e=>setProbe(e.target.value as Probe)}>{probeKeys.map(k=><option key={k} value={k}>{t(k)}</option>)}</select>
        <button type="button" data-batch disabled={!api||busy||!picked.length} onClick={()=>void act(()=>enqueue(available.filter(m=>picked.includes(m.id))))}>{t('batch')} · {picked.length}/8</button>
      </div>
      <p>{benchmark}</p>
      {available.map((m) => {
        const v = stats(m, history, p.currency);
        const key=fingerprint(m);
        const profile=p.profiles?.find(x=>x.key===key)??{key,context:0,vision:false};
        const update=(change:Partial<typeof profile>)=>set({...p,profiles:[{...profile,...change},...(p.profiles??[]).filter(x=>x.key!==key&&s.providers.some(m=>fingerprint(m)===x.key))]});
        const index=ranking.findIndex(x=>x.id===m.id);
        const task = s.tasks.find(
          (task) =>
            ids.includes(task.id) &&
            task.steps[0].providerId === m.id &&
            inProgress(task.status),
        );
        return (
          <article key={m.id} className="studio-row">
            <div>
              <label><input type="checkbox" data-pick-model checked={picked.includes(m.id)} disabled={busy||(!picked.includes(m.id)&&picked.length>=8)} onChange={e=>pick(e.target.checked?[...picked,m.id]:picked.filter(x=>x!==m.id))}/>
              <strong>{m.name} · {m.model}</strong></label>
              <small style={{ display: "block", overflowWrap: "anywhere" }}>
                {m.baseUrl}
              </small>
              <small>
                {t("pass")} {v.passed}/{v.tests} · ✓ {v.ok}/{v.count} ·{" "}
                {v.latency ?? "—"} ms · {p.currency} {v.cost?.toFixed(6) ?? "—"}
              </small>
              <div><small>{v.throughput?.toFixed(1)??'—'} Token/s · {t('value')} {index<0?'—':`#${index+1}`} · {v.byCategory.map(x=>`${t(x.category)} ${x.passed}/${x.tests}`).join(' · ')}</small></div>
              <div className="flow-actions">
                <label>{t('context')} <input type="number" style={{width:100}} min="0" max="10000000" value={profile.context} onChange={e=>update({context:Number(e.target.value)})}/></label>
                <label><input type="checkbox" checked={profile.vision} onChange={e=>update({vision:e.target.checked})}/>{t('vision')}</label>
              </div>
            </div>
            {task ? (
              <button onClick={() => void act(() => api!.cancelTask(task.id))}>
                {translate(s.locale, "cancel")}
              </button>
            ) : (
              <button
                data-benchmark
                disabled={busy || !api}
                onClick={()=>void act(()=>enqueue([m]))}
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
