import { useState } from "react";
import { promptLimit } from "../shared/templates";
import { translate } from "./i18n";
import { studioText } from "./studio-i18n";
import { originalRound, inProgress, type StudioProps } from "./ComparePage";
import MessageOutput, { splitOutput } from "./MessageOutput";

export function replacement(answer: string, filename: string) {
  const blocks = splitOutput(answer).filter((p) => p.kind === "artifact");
  if (
    blocks.length !== 1 ||
    !/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n {0,3}\1[ \t]*\r?$/m.test(answer)
  )
    return;
  const block = blocks[0];
  if (
    !block.content.trim() ||
    block.content.length > 160000 ||
    block.content.includes("\0")
  )
    return;
  if (
    block.name &&
    !/^snippet-\d+\./.test(block.name) &&
    block.name.split(/[\\/]/).pop() !== filename
  )
    return;
  return block.content;
}

interface Props extends StudioProps {
  content: string;
  disabled: boolean;
  onDraft: (text: string) => void;
  filename?: string;
  onPropose?: (text: string) => void;
  onBundle?: (answer: string) => void;
}
export function FileAssistant(props: Props) {
  const {
    content,
    disabled,
    locale,
    onDraft,
    providers,
    tasks,
    workspaceId,
    projectId,
    localOnly,
    filename,
  } = props;
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  const s = (key: Parameters<typeof studioText>[1]) => studioText(locale, key);
  const api = window.leenflow;
  const [review, setReview] = useState("");
  const [provider, setProvider] = useState("");
  const [request, setRequest] = useState<{ id: string; prompt: string }>();
  const [busy, setBusy] = useState(false);
  const task = tasks.find((x) => x.id === request?.id);
  const round = task && originalRound(task);
  const step = round?.steps[0];
  const pending = !!round && inProgress(round.status);
  const enabled = providers.filter((p) => p.enabled && (!localOnly || p.local));
  const recipient = enabled.find((p) => p.id === provider) ?? enabled[0];
  const ready = review === content && !!review && !disabled;
  const current = !!task && request?.prompt === content && !disabled;
  const proposal =
    filename && current && round?.status === "completed" && step?.output
      ? replacement(step.output, filename)
      : undefined;
  async function action(run: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await run();
    } catch (e) {
      props.onError(e);
    } finally {
      setBusy(false);
    }
  }
  async function prepare() {
    if (!api || !recipient || pending || !ready) return;
    const id = await api.askFile({
      workspaceId,
      projectId,
      locale,
      localOnly,
      mode: "confirm",
      preferredProviderId: recipient.id,
      prompt: content,
    });
    setRequest({ id, prompt: content });
    setReview("");
  }
  return (
    <div className="stage-text">
      {ready && <pre>{content}</pre>}
      <div className="studio-row">
        <small>
          {content.length} / {promptLimit}
        </small>
        <button
          disabled={disabled || content.length > promptLimit || busy}
          onClick={() => {
            if (ready) {
              setReview("");
              onDraft(content);
            } else setReview(content);
          }}
        >
          {ready ? s("stage") : s("next")}
        </button>
      </div>
      {ready && (
        <div className="studio-row file-recipient">
          {recipient ? (
            <>
              <label>
                {t("recipient")}{" "}
                <select
                  value={recipient.id}
                  onChange={(e) => setProvider(e.target.value)}
                >
                  {enabled.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.model}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="primary prepare-file"
                disabled={!api || busy || pending}
                onClick={() => void action(prepare)}
              >
                {filename ? s("suggest") : s("ask")}
              </button>
            </>
          ) : (
            <button onClick={props.onModels}>{t("models")}</button>
          )}
        </div>
      )}
      {task && round && step && (
        <section className="file-answer">
          <div className="studio-row">
            <strong>
              {step.providerName} · {step.model}
            </strong>
            <span role="status">
              {t(
                round.status === "awaiting-approval"
                  ? "awaiting"
                  : round.status,
              )}
            </span>
          </div>
          {round.status === "awaiting-approval" ? (
            <>
              <p>{step.connectionFingerprint}</p>
              <pre>{round.prompt}</pre>
              <button
                className="primary approve-file"
                disabled={
                  busy || !current || !api || (localOnly && !step.local)
                }
                onClick={() => void action(() => api!.approveStep(task.id))}
              >
                {s("approveFile")}
              </button>
            </>
          ) : (
            <details>
              <summary>{s("input")}</summary>
              <pre>{round.prompt}</pre>
            </details>
          )}
          {step.output && (
            <MessageOutput
              text={step.output}
              locale={locale}
              onError={props.onError}
              onNotice={props.onNotice}
            />
          )}
          {step.error && <p role="alert">{step.error}</p>}
          <div className="studio-row">
            {pending && (
              <button
                disabled={busy}
                onClick={() => void action(() => api!.cancelTask(task.id))}
              >
                {t("stop")}
              </button>
            )}
            {props.onBundle && current && round.status === 'completed' && step.output && <button className="preview-bundle" onClick={()=>props.onBundle?.(step.output)}>{locale.startsWith('zh')?'审核多文件修改清单':'Review multi-file changes'}</button>}
            {proposal && (
              <button
                className="primary preview-proposal"
                onClick={() => props.onPropose?.(proposal)}
              >
                {s("proposal")}
              </button>
            )}
            <button onClick={() => props.onOpen(task)}>{s("open")}</button>
          </div>
        </section>
      )}
    </div>
  );
}
