import { useEffect, useRef, useState } from "react";
import { Database } from "lucide-react";

export interface MenuItem {
  label?: string;
  shortcut?: string;
  onClick?: () => void;
  enabled?: boolean;
  checked?: boolean;
  separator?: boolean;
  items?: MenuItem[];
}

export interface Menu {
  label: string;
  items: MenuItem[];
}

function renderItem(item: MenuItem, close: () => void, key: string) {
  if (item.separator) {
    return <div className="menu-sep" key={key} />;
  }

  if (item.items?.length) {
    return (
      <div className="menu-item has-submenu" key={key}>
        <span className="menu-label">{item.label}</span>
        <span className="menu-arrow">›</span>
        <div className="menu-submenu">
          {item.items.map((sub, i) => renderItem(sub, close, `${key}-${i}`))}
        </div>
      </div>
    );
  }

  const disabled = item.enabled === false;
  return (
    <button
      key={key}
      className="menu-item"
      disabled={disabled}
      onClick={() => {
        item.onClick?.();
        close();
      }}
    >
      <span className="menu-label">
        {item.checked ? "• " : ""}
        {item.label}
      </span>
      {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
    </button>
  );
}

export default function MenuBar({ menus }: { menus: Menu[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDown(event: MouseEvent) {
      if (!barRef.current?.contains(event.target as Node)) {
        setOpen(null);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(null);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="menubar" ref={barRef}>
      <span className="menubar-brand">
        <Database size={15} strokeWidth={1.75} />
        DBDRust
      </span>
      {menus.map((menu) => (
        <div className={`menu${open === menu.label ? " open" : ""}`} key={menu.label}>
          <button
            className="menu-title"
            onClick={() => setOpen(open === menu.label ? null : menu.label)}
            onMouseEnter={() => {
              if (open) setOpen(menu.label);
            }}
          >
            {menu.label}
          </button>
          {open === menu.label && (
            <div className="menu-dropdown">
              {menu.items.map((item, i) =>
                renderItem(item, () => setOpen(null), `${menu.label}-${i}`),
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
