import { useState } from "react";
import { Bot } from "lucide-react";
import type { StudioProps } from "../ComparePage";
import { translate } from "../i18n";
import { studioText } from "../studio-i18n";
import { libraryKey, loadLibrary } from "../local-library";
import { txt } from "./text";
import {
  directoryKey,
  readDirectory,
  empty,
  validDirectory,
  removePerson,
  presets,
  portable,
  candidates,
  recall,
  type Directory,
  type Persona,
  type Memory,
  type Team,
} from "./data";
import "./center.css";
export function AgentCenter(props: StudioProps) {
  const {
    workspaceId,
    projectId,
    locale,
    providers,
    plugins,
    onError,
    onNotice,
  } = props;
  const t = (k: Parameters<typeof translate>[1]) => translate(locale, k),
    a = (k: Parameters<typeof txt>[1]) => txt(locale, k);
  const key = directoryKey(workspaceId, projectId);
  const [stored, set] = useState(() => readDirectory(key));
  const d = stored ?? empty();
  const base = presets(locale);
  const people = [
    ...d.people,
    ...base.filter((p) => !d.people.some((c) => c.id === p.id)),
  ];
  const [chosen, pick] = useState("lead");
  const current = people.find((p) => p.id === chosen) ?? people[0];
  const [tab, switchTab] = useState<"agents" | "memory" | "teams">("agents");
  const [draft, edit] = useState<Persona>();
  const [note, write] = useState<Memory>({ id: "", owner: "", body: "" });
  const [team, build] = useState<Team>({ id: "", name: "", members: [] });
  const [suggest, show] = useState(false);
  const [filter, search] = useState("");
  const [goal, ask] = useState("");
  const [checked, check] = useState<string[]>([]);
  const [teamGoal, setTeamGoal] = useState("");
  const [teamAuto, setTeamAuto] = useState(false);
  const [adjustPlan, setAdjustPlan] = useState(false);
  const [adaptive, setAdaptive] = useState(false);
  const [busy, lock] = useState(false);
  const [auto, runAuto] = useState(false);
  const [library] = useState(
    () => loadLibrary(libraryKey(workspaceId, projectId)).docs,
  );
  if (!stored) return <p role="alert">{studioText(locale, "storageError")}</p>;
  const scoped = props.tasks.filter(
    (task) =>
      task.workspaceId === workspaceId &&
      (task.projectId ?? "") === (projectId ?? ""),
  );
  function save(next: Directory) {
    try {
      if (!validDirectory(next) || JSON.stringify(next).length > 500000)
        throw Error("80 / 30 / 200");
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
      onNotice(t("saved"));
      return true;
    } catch (e) {
      onError(e);
      return false;
    }
  }
  async function savePerson(next:Directory, person:Persona, remove=false){
    if(busy || !window.leenflow) return;
    lock(true);
    try {
      if(!validDirectory(next)||JSON.stringify(next).length>500000)throw Error('80 / 30 / 200');
      const {id,local,model,plugins}=person;
      await window.leenflow.setAgentRule({workspaceId,projectId},id,remove?null:{id,local,model,plugins});
      if(save(next)) choose(remove?'lead':id);
    } catch(e){onError(e);} finally {lock(false);}
  }
  function choose(id: string) {
    pick(id);
    edit(undefined);
    check([]);
    runAuto(false);
  }
  const item = (id: string) => people.find((p) => p.id === id);
  const local = props.localOnly || current.local;
  const available = providers.filter((p) => p.enabled && (!local || p.local));
  const model = available.find((p) => p.id === current.model);
  const docs = library.filter((doc) => current.docs.includes(doc.name));
  const notes = recall(d.notes, current.id, goal);
  const context = [
    ...notes.filter((n) => checked.includes(n.id)).map((n) => n.body),
    ...docs
      .filter((doc) => checked.includes("doc:" + doc.name))
      .map((doc) => doc.name + "\n" + doc.text.slice(0, 4000)),
  ];
  const selected = plugins.filter(
    (p) =>
      p.enabled &&
      current.plugins.includes(p.id) &&
      checked.includes("tool:" + p.id),
  );
  const confirmRequired = context.length > 0 || selected.length > 0;
  const prompt = [
    goal.trim(),
    `[${current.name}] ${current.role}`,
    ...context.map((c) => `[Reference only]\n${c}`),
  ].join("\n\n");
  async function send() {
    const api = window.leenflow;
    if (!api || busy) return;
    lock(true);
    try {
      const task = await api.createAgentTask(current.id, {
        workspaceId,
        projectId,
        locale,
        prompt,
        preferredProviderId: current.model,
        mode: auto && !confirmRequired ? "auto" : "confirm",
        localOnly: local,
        pluginIds: selected.map((p) => p.id),
      }, context.length > 0);
      check([]);
      await api.startTask(task.id);
      props.onOpen(task);
    } catch (e) {
      onError(e);
    } finally {
      lock(false);
    }
  }
  function toggle(ids: string[], id: string) {
    return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  }
  const choices = (
    entries: { id: string; name: string }[],
    ids: string[],
    update: (next: string[]) => void,
    max: number,
  ) => (
    <div className="compare-picks">
      {entries.map((e) => (
        <label key={e.id}>
          <input
            type="checkbox"
            checked={ids.includes(e.id)}
            disabled={!ids.includes(e.id) && ids.length >= max}
            onChange={() => update(toggle(ids, e.id))}
          />
          {e.name}
        </label>
      ))}
    </div>
  );
  const blank = () => ({
    id: crypto.randomUUID(),
    avatar: "✦",
    name: "",
    role: "",
    local: false,
    model: "",
    plugins: [],
    docs: [],
  });
  return (
    <div className="page-content agent-center">
      <header className="page-title">
        <div>
          <h1>
            <Bot />
            {a("agents")}
          </h1>
          <p>{a("scope")}</p>
        </div>
      </header>
      <nav className="flow-actions">
        {(["agents", "memory", "teams"] as const).map((k) => (
          <button
            key={k}
            data-hub={k}
            aria-pressed={tab === k}
            onClick={() => {
              switchTab(k);
              check([]);
              search("");
            }}
          >
            {a(k)}
          </button>
        ))}
      </nav>
      {tab === "agents" && (
        <>
          <div className="flow-actions">
            <input
              type="search"
              aria-label={a("agents")}
              placeholder={a("agents")}
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            <button onClick={() => edit(blank())}>+ {t("add")}</button>
            <label>
              {a("import")}{" "}
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    if (f.size > 16384) throw Error("16 KiB");
                    edit(portable(JSON.parse(await f.text())));
                  } catch (err) {
                    onError(err);
                  }
                }}
              />
            </label>
          </div>
          <div className="agent-grid">
            <aside>
              {people
                .filter((p) =>
                  p.name.toLowerCase().includes(filter.toLowerCase()),
                )
                .map((p) => (
                  <button
                    key={p.id}
                    data-person={p.id}
                    aria-pressed={p.id === current.id}
                    onClick={() => choose(p.id)}
                  >
                    <b>{p.avatar}</b>
                    {p.name}
                  </button>
                ))}
            </aside>
            <section className="studio-sheet">
              {draft ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draft.name.trim() && draft.role.trim())
                      void savePerson({
                        ...d,
                        people: [draft,...d.people.filter((p) => p.id !== draft.id)],
                      }, draft);
                  }}
                >
                  <div className="flow-fields">
                    <label>
                      {a("avatar")}
                      <input
                        required
                        maxLength={8}
                        value={draft.avatar}
                        onChange={(e) =>
                          edit({ ...draft, avatar: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {t("name")}
                      <input
                        required
                        maxLength={48}
                        value={draft.name}
                        onChange={(e) =>
                          edit({ ...draft, name: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    {a("role")}
                    <textarea
                      required
                      rows={4}
                      maxLength={1800}
                      value={draft.role}
                      onChange={(e) => edit({ ...draft, role: e.target.value })}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.local}
                      onChange={(e) =>
                        edit({ ...draft, local: e.target.checked, model: "" })
                      }
                    />
                    {t("localOnly")}
                  </label>
                  <select
                    aria-label={t("recipient")}
                    value={draft.model}
                    onChange={(e) => edit({ ...draft, model: e.target.value })}
                  >
                    <option value="">{t("auto")}</option>
                    {providers
                      .filter((p) => p.enabled && (!draft.local || p.local))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {p.model}
                        </option>
                      ))}
                  </select>
                  <p>{a("allow")}</p>
                  {choices(
                    plugins,
                    draft.plugins,
                    (ids) => edit({ ...draft, plugins: ids }),
                    8,
                  )}
                  <p>{studioText(locale, "knowledge")}</p>
                  {choices(
                    library.map((doc) => ({ id: doc.name, name: doc.name })),
                    draft.docs,
                    (ids) => edit({ ...draft, docs: ids }),
                    4,
                  )}
                  <div className="flow-actions">
                    <button type="button" onClick={() => edit(undefined)}>
                      {t("cancel")}
                    </button>
                    <button className="primary">{t("save")}</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="studio-row">
                    <strong>
                      {current.avatar} {current.name}
                    </strong>
                    <div className="flow-actions">
                      <button onClick={() => edit(current)}>{t("edit")}</button>
                      <button
                        onClick={() => {
                          const { name, avatar, role } = current;
                          void window.leenflow
                            ?.exportArtifact({
                              name: "agent.json",
                              content: JSON.stringify(
                                { name, avatar, role },
                                null,
                                2,
                              ),
                            })
                            .catch(onError);
                        }}
                      >
                        {t("export")}
                      </button>
                      {d.people.includes(current) && (
                        <button
                          onClick={() => {
                            if (!confirm(t("confirmDelete"))) return;
                            const preset = base.some(
                              (p) => p.id === current.id,
                            );
                            void savePerson(preset ? {
                              ...d,people:d.people.filter(p=>p.id!==current.id),
                            } : removePerson(d,current.id),current,true);
                          }}
                        >
                          {base.some((p) => p.id === current.id)
                            ? a("reset")
                            : t("remove")}
                        </button>
                      )}
                    </div>
                  </div>
                  <p>{current.role}</p>
                  <small>
                    {local ? t("localOnly") : t("recipient")} ·{" "}
                    {model
                      ? `${model.name} · ${model.model} · ${model.baseUrl}`
                      : current.model
                        ? t("noModels")
                        : t("auto")}
                  </small>
                  <textarea
                    data-goal
                    required
                    rows={4}
                    value={goal}
                    maxLength={16000}
                    placeholder={t("placeholder")}
                    onChange={(e) => ask(e.target.value)}
                  />
                  <small>{a("attach")}</small>
                  {choices(
                    [
                      ...notes.map((n) => ({ id: n.id, name: n.body })),
                      ...docs.map((doc) => ({
                        id: "doc:" + doc.name,
                        name: doc.name,
                      })),
                      ...plugins
                        .filter(
                          (p) => current.plugins.includes(p.id) && p.enabled,
                        )
                        .map((p) => ({
                          id: "tool:" + p.id,
                          name:
                            p.name + (p.kind === "mcp" ? " · " + p.url : ""),
                        })),
                    ],
                    checked,
                    check,
                    18,
                  )}
                  <details>
                    <summary>
                      {a("review")} · {prompt.length}/24000
                    </summary>
                    <pre>{prompt}</pre>
                  </details>
                  <div className="flow-actions">
                    <select
                      aria-label={a("review")}
                      disabled={confirmRequired}
                      value={auto && !confirmRequired ? "auto" : "confirm"}
                      onChange={(e) => runAuto(e.target.value === "auto")}
                    >
                      <option value="confirm">{t("confirm")}</option>
                      <option value="auto">{t("auto")}</option>
                    </select>
                    {!available.length && (
                      <button onClick={props.onModels}>{t("models")}</button>
                    )}
                    <button
                      data-agent-send
                      className="primary"
                      disabled={
                        !window.leenflow ||
                        busy ||
                        !goal.trim() ||
                        !available.length ||
                        (!!current.model && !model) ||
                        prompt.length > 24000
                      }
                      onClick={send}
                    >
                      {t("send")}
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}
      {tab === "memory" && (
        <section className="studio-sheet">
          <div className="flow-actions">
            <select
              value={note.owner}
              onChange={(e) => write({ ...note, owner: e.target.value })}
            >
              <option value="">{a("shared")}</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button onClick={() => show(!suggest)} aria-pressed={suggest}>
              {a("suggest")}
            </button>
          </div>
          {suggest && (
            <div className="memory-list">
              {candidates(
                scoped.flatMap((task) => [
                  task.prompt.split("\n\n[", 1)[0],
                  ...(task.turns ?? []).map(
                    (r) => r.prompt.split("\n\n[", 1)[0],
                  ),
                ]),
              ).map((s) => (
                <button key={s} onClick={() => write({ ...note, body: s })}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <textarea
            data-memory
            rows={3}
            maxLength={1000}
            value={note.body}
            onChange={(e) => write({ ...note, body: e.target.value })}
          />
          <div className="flow-actions">
            <input
              type="search"
              placeholder={a("memory")}
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            <button
              className="primary"
              disabled={!note.body.trim()}
              onClick={() => {
                if (
                  save({
                    ...d,
                    notes: [
                      { ...note, id: note.id || crypto.randomUUID() },
                      ...d.notes.filter((n) => n.id !== note.id),
                    ],
                  })
                )
                  write({ ...note, id: "", body: "" });
              }}
            >
              {t("save")}
            </button>
          </div>
          {d.notes
            .filter((n) => n.body.toLowerCase().includes(filter.toLowerCase()))
            .map((n) => (
              <article key={n.id}>
                <small>{item(n.owner)?.name ?? a("shared")}</small>
                <p>{n.body}</p>
                <button onClick={() => write(n)}>{t("edit")}</button>
                <button
                  onClick={() => {
                    if (
                      confirm(t("confirmDelete")) &&
                      save({
                        ...d,
                        notes: d.notes.filter((x) => x.id !== n.id),
                      }) &&
                      note.id === n.id
                    )
                      write({ owner: "", body: "", id: "" });
                  }}
                >
                  {t("remove")}
                </button>
              </article>
            ))}
        </section>
      )}
      {tab === "teams" && (
        <section className="studio-sheet">
          <input
            placeholder={t("name")}
            maxLength={50}
            value={team.name}
            onChange={(e) => build({ ...team, name: e.target.value })}
          />{" "}
          · {team.members.length}/8
          {choices(
            people,
            team.members,
            (members) => build({ ...team, members }),
            8,
          )}
          <button
            className="primary"
            disabled={
              !team.name.trim() ||
              team.members.length < 2 ||
              team.members.some((id) => !item(id))
            }
            onClick={() => {
              if (
                save({
                  ...d,
                  teams: [
                    { ...team, id: team.id || crypto.randomUUID() },
                    ...d.teams.filter((x) => x.id !== team.id),
                  ],
                })
              )
                build({ id: "", name: "", members: [] });
            }}
          >
            {t("save")}
          </button>
          {!!d.teams.length && (
            <>
              <p>{a("teamHint")}</p>
              <label><input type="checkbox" data-adjust-plan checked={adjustPlan} onChange={e=>setAdjustPlan(e.target.checked)}/>{a('adjustPlan')}</label>
              <label><input type="checkbox" data-adaptive checked={adaptive} onChange={e=>setAdaptive(e.target.checked)}/>{a('adaptive')}</label>
              <textarea
                data-team-goal
                rows={3}
                maxLength={16000}
                placeholder={t("placeholder")}
                value={teamGoal}
                onChange={(e) => setTeamGoal(e.target.value)}
              />
              <select
                data-team-mode
                aria-label={a("collaborate")}
                value={teamAuto ? "auto" : "confirm"}
                onChange={(e) => setTeamAuto(e.target.value === "auto")}
              >
                <option value="confirm">{t("confirm")}</option>
                <option value="auto">{t("auto")}</option>
              </select>
            </>
          )}
          {d.teams.map((g) => (
            <article key={g.id}>
              <strong>{g.name}</strong>
              <p>
                {g.members
                  .map((id) => {
                    const person = item(id)!;
                    const p = providers.find((p) => p.id === person.model);
                    return `${person.name} · ${p ? `${p.model} (${p.baseUrl})` : person.model ? t("noModels") : t("auto")}`;
                  })
                  .join(" → ")}
              </p>
              <button
                className="primary"
                data-collaborate
                disabled={busy || !window.leenflow || !teamGoal.trim()}
                onClick={async () => {
                  lock(true);
                  try {
                    const api = window.leenflow!;
                    const task = await api.createTeam({
                      workspaceId,
                      projectId,
                      locale,
                      prompt: teamGoal,
                      adjustPlan,
                      adaptive,
                      mode: teamAuto ? "auto" : "confirm",
                      preferredProviderId: "",
                      localOnly: props.localOnly,
                      members: g.members.map((id) => {
                        const { name, role, model, local } = item(id)!;
                        return { id, name, role, model, local };
                      }),
                    });
                    await api.startTask(task.id);
                    props.onOpen(task);
                  } catch (e) {
                    onError(e);
                  } finally {
                    lock(false);
                  }
                }}
              >
                {a("collaborate")}
              </button>
              <button onClick={() => build(g)}>{t("edit")}</button>
              <button
                onClick={() => {
                  if (confirm(t("confirmDelete")))
                    save({ ...d, teams: d.teams.filter((x) => x.id !== g.id) });
                }}
              >
                {t("remove")}
              </button>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
