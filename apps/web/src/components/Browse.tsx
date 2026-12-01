import { useState } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { Modal } from "./shared";
export function ViewSwitch({
  cards,
  change,
}: {
  cards: boolean;
  change: (cards: boolean) => void;
}) {
  return (
    <div className="switcher" aria-label="显示方式">
      {[
        { cards: false, label: "列表视图", Icon: List },
        { cards: true, label: "卡片视图", Icon: LayoutGrid },
      ].map((option) => (
        <button
          type="button"
          aria-label={option.label}
          title={option.label}
          aria-pressed={cards === option.cards}
          key={option.label}
          onClick={() => change(option.cards)}
        >
          <option.Icon size={16} />
        </button>
      ))}
    </div>
  );
}
export function SearchBox({
  value,
  set,
  placeholder,
}: {
  value: string;
  set: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="browse-search">
      <Search size={16} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Picker({
  title,
  options,
  chosen,
  toggle,
  close,
}: {
  title: string;
  options: { id: string; label: string }[];
  chosen: string[];
  toggle: (id: string) => void;
  close: () => void;
}) {
  const [query, set] = useState("");
  const matches = options.filter((o) =>
    o.label.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Modal title={title} close={close}>
      <SearchBox placeholder={"搜索" + title} value={query} set={set} />
      <div className="options">
        {matches.map((o) => (
          <button
            type="button"
            key={o.id}
            aria-pressed={chosen.includes(o.id)}
            onClick={() => toggle(o.id)}
          >
            {o.label}
            <span>{chosen.includes(o.id) ? "✓" : ""}</span>
          </button>
        ))}
        {!matches.length && <p>没有匹配项</p>}
      </div>
      <button type="button" className="primary" onClick={close}>
        完成
      </button>
    </Modal>
  );
}
