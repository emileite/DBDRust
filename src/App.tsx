import { useEffect, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import { toPng } from "html-to-image";
import {
  useModelStore,
  type ActiveTool,
  type ColumnLevel,
} from "./state/useModelStore";
import {
  confirmDropExtraTables,
  copyText,
  generateHtmlReport,
  generateSimpleWebFront,
  loadConnections,
  openModelDialog,
  readClipboardText,
  pickSqliteFile,
  mysqlReverseEngineer,
  reverseEngineerOdbc,
  reverseEngineerSqliteDialog,
  saveConnections,
  saveHtmlDialog,
  saveImageDialog,
  saveModelDialog,
  savePdfDialog,
  savePhpDialog,
  syncMysql,
  syncSqliteDialog,
} from "./lib/tauri";
import {
  createImage,
  createNote,
  createRegion,
  createTable,
  deleteImage,
  deleteNote,
  deleteRegion,
  deleteRelation,
  deleteTable,
  mergeModel,
  pasteImage,
  pasteNote,
  pasteRegion,
  pasteTable,
  summaryFromModel,
} from "./lib/modelOps";
import type { ScriptMode } from "./types/export";
import type { Model, ModelImage, Note, Region, Table } from "./types/model";
import type { SavedConnection } from "./types/connection";
import { pickImage, type PickedImage } from "./lib/images";
import MenuBar, { type Menu } from "./components/MenuBar";
import ToolsPalette from "./components/ToolsPalette";
import ModelPalette from "./components/ModelPalette";
import DatatypesPalette from "./components/DatatypesPalette";
import InfoPalette from "./components/InfoPalette";
import QueryPanel from "./components/QueryPanel";
import MysqlConnectionDialog from "./components/MysqlConnectionDialog";
import OdbcConnectionDialog from "./components/OdbcConnectionDialog";
import DataImporterDialog from "./components/DataImporterDialog";
import DatabaseStorageDialog from "./components/DatabaseStorageDialog";
import ConnectionsDialog from "./components/ConnectionsDialog";
import StatusBar from "./components/StatusBar";
import DiagramCanvas from "./components/DiagramCanvas";
import TableEditor from "./components/TableEditor";
import RelationEditor from "./components/RelationEditor";
import NoteEditor from "./components/NoteEditor";
import ImageEditor from "./components/ImageEditor";
import RegionEditor from "./components/RegionEditor";
import DatatypeEditor from "./components/DatatypeEditor";
import ExportSqlDialog from "./components/ExportSqlDialog";

type SingleObject =
  | { kind: "table"; data: Table }
  | { kind: "note"; data: Note }
  | { kind: "region"; data: Region }
  | { kind: "image"; data: ModelImage };

type ClipboardObject = SingleObject | { kind: "objects"; items: SingleObject[] };

function selectionItems(model: Model, ids: string[]): SingleObject[] {
  const items: SingleObject[] = [];
  for (const id of ids) {
    if (id.startsWith("rel-")) continue;
    if (id.startsWith("note-")) {
      const note = model.notes.find((n) => `note-${n.id}` === id);
      if (note) items.push({ kind: "note", data: note });
    } else if (id.startsWith("image-")) {
      const image = model.images.find((i) => `image-${i.id}` === id);
      if (image) items.push({ kind: "image", data: image });
    } else if (id.startsWith("region-")) {
      const region = model.regions.find((r) => `region-${r.id}` === id);
      if (region) items.push({ kind: "region", data: region });
    } else {
      const table = model.tables.find((t) => String(t.id) === id);
      if (table) items.push({ kind: "table", data: table });
    }
  }
  return items;
}

function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal about-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>About DBDRust</span>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="about-body">
          <p>
            Rust + Tauri rewrite of DBDesigner Fork (EER modeling + SQL
            export).
          </p>
          <p>License GPL-3.0. Target behavior: original DBDesigner.</p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const {
    documents,
    activeIndex,
    loaded,
    dirty,
    error,
    selectedTableId,
    selectedRelationId,
    selectedNoteId,
    selectedImageId,
    selectedRegionId,
    selectedDatatypeId,
    past,
    future,
    display,
    multiSelection,
    viewport,
    activeRelationKind,
    activeTool,
    setActiveTool,
    workMode,
    setWorkMode,
    switchDocument,
    closeDocument,
    closeAll,
    setLoaded,
    markSaved,
    undo,
    redo,
    updateDisplay,
    setError,
    clear,
  } = useModelStore();

  const [busy, setBusy] = useState(false);
  const [editingTableId, setEditingTableId] = useState<number | null>(null);
  const [pendingImage, setPendingImage] = useState<PickedImage | null>(null);
  const [saveInfo, setSaveInfo] = useState<string | null>(null);
  const [exportMode, setExportMode] = useState<ScriptMode | null>(null);
  const [showTools, setShowTools] = useState(true);
  const [showModelPalette, setShowModelPalette] = useState(true);
  const [showDatatypesPalette, setShowDatatypesPalette] = useState(false);
  const [showInfoPalette, setShowInfoPalette] = useState(false);
  const [sqlitePath, setSqlitePath] = useState<string | null>(null);
  const [mysqlUrl, setMysqlUrl] = useState<string | null>(null);
  const [odbcUrl, setOdbcUrl] = useState<string | null>(null);
  const [odbcDialog, setOdbcDialog] = useState<
    "connect" | "reverse" | "save" | null
  >(null);
  const [mysqlDialog, setMysqlDialog] = useState<
    "connect" | "reverse" | "save" | null
  >(null);
  const [connections, setConnections] = useState<SavedConnection[]>([]);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [dataImporterOpen, setDataImporterOpen] = useState(false);
  const [dbStorageOpen, setDbStorageOpen] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  async function handleOpen() {
    setBusy(true);
    setSaveInfo(null);
    try {
      const result = await openModelDialog();
      if (result) setLoaded(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleAddModel() {
    try {
      const source = await openModelDialog();
      const state = useModelStore.getState();
      if (!source || !state.loaded) return;
      state.updateModel(mergeModel(state.loaded.model, source.model));
      setSaveInfo(
        `Added model "${source.summary.model_name || "(untitled)"}".`,
      );
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleSave() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    try {
      const saved = await saveModelDialog(
        state.loaded.xml,
        state.dirty ? state.loaded.model : null,
      );
      if (saved) {
        markSaved(saved.xml);
        setSaveInfo(
          state.dirty
            ? `Changes saved to ${saved.path}`
            : `Saved to ${saved.path}`,
        );
      }
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleSync(dropExtra = false) {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    if (dropExtra) {
      const confirmed = await confirmDropExtraTables();
      if (!confirmed) return;
    }
    setBusy(true);
    setSaveInfo(null);
    try {
      const result = await syncSqliteDialog(state.loaded.model, dropExtra);
      if (result) {
        const { report } = result;
        const warnings =
          report.warnings.length > 0
            ? ` Warnings: ${report.warnings.join("; ")}`
            : "";
        setSaveInfo(
          `Synchronised ${result.path}: ${report.tables_created} table(s) created, ` +
            `${report.tables_dropped} dropped, ${report.columns_added} column(s) added.${warnings}`,
        );
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function newConnectionId(): string {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function addConnection(connection: SavedConnection) {
    setConnections((previous) => {
      const next = [...previous, connection];
      void saveConnections(next).catch((e) => setError(String(e)));
      return next;
    });
  }

  function handleOpenConnections() {
    setConnectionsOpen(true);
    void loadConnections()
      .then(setConnections)
      .catch((e) => setError(String(e)));
  }

  function handleDeleteConnection(id: string) {
    setConnections((previous) => {
      const next = previous.filter((connection) => connection.id !== id);
      void saveConnections(next).catch((e) => setError(String(e)));
      return next;
    });
  }

  async function handleAddSqliteConnection() {
    try {
      const selected = await pickSqliteFile();
      if (!selected) return;
      const fileName = selected.split(/[\\/]/).pop() ?? "SQLite";
      addConnection({
        id: newConnectionId(),
        name: fileName.replace(/\.[^.]+$/, ""),
        kind: "sqlite",
        target: selected,
      });
    } catch (e) {
      setError(String(e));
    }
  }

  function handleMysqlSaveConnection(url: string) {
    const database = decodeURIComponent(url.split("/").pop() ?? "mysql");
    addConnection({
      id: newConnectionId(),
      name: database || "mysql",
      kind: "mysql",
      target: url,
    });
    setMysqlUrl(url);
    setMysqlDialog(null);
  }

  function handleUseConnection(connection: SavedConnection) {
    if (connection.kind === "sqlite") {
      setSqlitePath(connection.target);
    } else if (connection.kind === "odbc") {
      setOdbcUrl(connection.target);
    } else {
      setMysqlUrl(connection.target);
    }
    setConnectionsOpen(false);
    setSaveInfo(`Selected connection "${connection.name}".`);
  }

  function handleMysqlConnect(url: string) {
    setMysqlUrl(url);
    setSaveInfo("Connected to MySQL.");
    setMysqlDialog(null);
  }

  async function handleMysqlReverse(url: string) {
    setBusy(true);
    setSaveInfo(null);
    try {
      const result = await mysqlReverseEngineer(url);
      setLoaded(result);
      setMysqlUrl(url);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      setMysqlDialog(null);
    }
  }

  async function handleSyncMysql(dropExtra = false) {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    if (!mysqlUrl) {
      setMysqlDialog("connect");
      setError("Connect to MySQL first.");
      return;
    }
    if (dropExtra) {
      const confirmed = await confirmDropExtraTables();
      if (!confirmed) return;
    }
    setBusy(true);
    setSaveInfo(null);
    try {
      const report = await syncMysql(mysqlUrl, state.loaded.model, dropExtra);
      setSaveInfo(
        `Synchronised MySQL: ${report.tables_created} table(s) created, ` +
          `${report.tables_dropped} dropped, ${report.columns_added} column(s) added.` +
          (report.warnings.length ? ` Warnings: ${report.warnings.join("; ")}` : ""),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function handleOdbcConnect(name: string, connectionString: string) {
    setOdbcUrl(connectionString);
    setSaveInfo(`Connected via ODBC${name ? ` (${name})` : ""}.`);
    setOdbcDialog(null);
  }

  async function handleOdbcReverse(_name: string, connectionString: string) {
    setBusy(true);
    setSaveInfo(null);
    try {
      const result = await reverseEngineerOdbc(connectionString);
      setLoaded(result);
      setOdbcUrl(connectionString);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      setOdbcDialog(null);
    }
  }

  function handleOdbcSave(name: string, connectionString: string) {
    addConnection({
      id: newConnectionId(),
      name: name || "ODBC",
      kind: "odbc",
      target: connectionString,
    });
    setOdbcUrl(connectionString);
    setOdbcDialog(null);
  }

  async function handleReverseEngineering() {
    setBusy(true);
    setSaveInfo(null);
    try {
      const result = await reverseEngineerSqliteDialog();
      if (result) setLoaded(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handlePickSqlite() {
    try {
      const selected = await pickSqliteFile();
      if (selected) setSqlitePath(selected);
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleExportPdf() {
    const element = document.querySelector<HTMLElement>(".diagram-canvas");
    const state = useModelStore.getState();
    if (!element || !state.loaded) return;
    setBusy(true);
    try {
      state.viewport?.fitView();
      await new Promise((resolve) => setTimeout(resolve, 350));
      const dataUrl = await toPng(element, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });

      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("could not render image"));
        image.src = dataUrl;
      });

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "pt",
        format: "a4",
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 24;
      const maxWidth = pageWidth - margin * 2;
      const maxHeight = pageHeight - margin * 2;
      const ratio = Math.min(
        maxWidth / image.naturalWidth,
        maxHeight / image.naturalHeight,
      );
      const width = image.naturalWidth * ratio;
      const height = image.naturalHeight * ratio;
      pdf.addImage(
        dataUrl,
        "PNG",
        margin + (maxWidth - width) / 2,
        margin + (maxHeight - height) / 2,
        width,
        height,
      );

      const path = await savePdfDialog(pdf.output("datauristring"));
      if (path) setSaveInfo(`PDF saved to ${path}`);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleSimpleWebFront() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    setBusy(true);
    try {
      const php = await generateSimpleWebFront(state.loaded.model);
      const path = await savePhpDialog(php);
      if (path) setSaveInfo(`SimpleWebFront saved to ${path}`);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleHtmlReport() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    setBusy(true);
    try {
      const html = await generateHtmlReport(state.loaded.model);
      const path = await saveHtmlDialog(html);
      if (path) setSaveInfo(`HTML report saved to ${path}`);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleExportImage() {
    const element = document.querySelector<HTMLElement>(".diagram-canvas");
    const state = useModelStore.getState();
    if (!element || !state.loaded) return;
    setBusy(true);
    try {
      state.viewport?.fitView();
      await new Promise((resolve) => setTimeout(resolve, 350));
      const dataUrl = await toPng(element, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });
      const path = await saveImageDialog(dataUrl);
      if (path) setSaveInfo(`Image saved to ${path}`);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  function togglePlacementTool(tool: ActiveTool) {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    state.setActiveTool(state.activeTool === tool ? "pointer" : tool);
  }

  function handleAddTable() {
    togglePlacementTool("new-table");
  }

  function handleAddRegion() {
    togglePlacementTool("new-region");
  }

  function handleAddNote() {
    togglePlacementTool("new-note");
  }

  async function handleAddImage() {
    try {
      const picked = await pickImage();
      if (!picked) return;
      const state = useModelStore.getState();
      if (!state.loaded) return;
      setPendingImage(picked);
      state.setActiveTool("new-image");
    } catch (e) {
      setError(String(e));
    }
  }

  function handleSelectRelationKind(kind: number) {
    const state = useModelStore.getState();
    const same =
      state.activeTool === "relation" && state.activeRelationKind === kind;
    state.setActiveRelationKind(kind);
    state.setActiveTool(same ? "pointer" : "relation");
  }

  function handlePlace(tool: ActiveTool, x: number, y: number) {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    const model = state.loaded.model;
    if (tool === "new-table") {
      const next = createTable(model, x, y);
      state.updateModel(next);
      state.selectTable(next.tables[next.tables.length - 1].id);
    } else if (tool === "new-note") {
      const next = createNote(model, x, y);
      state.updateModel(next);
      state.selectNote(next.notes[next.notes.length - 1].id);
    } else if (tool === "new-region") {
      const next = createRegion(model, x, y);
      state.updateModel(next);
      state.selectRegion(next.regions[next.regions.length - 1].id);
    } else if (tool === "new-image") {
      if (!pendingImage) return;
      const next = createImage(model, pendingImage, x, y);
      state.updateModel(next);
      state.selectImage(next.images[next.images.length - 1].id);
      setPendingImage(null);
    } else {
      return;
    }
    state.setActiveTool("pointer");
  }

  function deleteSelected() {
    const state = useModelStore.getState();
    if (!state.loaded) return;

    if (state.multiSelection.length > 0) {
      let next = state.loaded.model;
      const ids = state.multiSelection;
      const relIds = ids
        .filter((id) => id.startsWith("rel-"))
        .map((id) => Number(id.slice(4)));
      const tableIds = ids
        .filter((id) => /^\d+$/.test(id))
        .map((id) => Number(id));
      const noteIds = ids
        .filter((id) => id.startsWith("note-"))
        .map((id) => Number(id.slice(5)));
      const imageIds = ids
        .filter((id) => id.startsWith("image-"))
        .map((id) => Number(id.slice(6)));
      const regionIds = ids
        .filter((id) => id.startsWith("region-"))
        .map((id) => Number(id.slice(7)));
      for (const id of relIds) next = deleteRelation(next, id);
      for (const id of tableIds) next = deleteTable(next, id);
      for (const id of noteIds) next = deleteNote(next, id);
      for (const id of imageIds) next = deleteImage(next, id);
      for (const id of regionIds) next = deleteRegion(next, id);
      state.updateModel(next);
      state.setMultiSelection([]);
      state.selectTable(null);
      return;
    }

    if (state.selectedRelationId !== null) {
      state.updateModel(
        deleteRelation(state.loaded.model, state.selectedRelationId),
      );
      state.selectRelation(null);
    } else if (state.selectedTableId !== null) {
      state.updateModel(deleteTable(state.loaded.model, state.selectedTableId));
      state.selectTable(null);
    } else if (state.selectedNoteId !== null) {
      state.updateModel(deleteNote(state.loaded.model, state.selectedNoteId));
      state.selectNote(null);
    } else if (state.selectedImageId !== null) {
      state.updateModel(deleteImage(state.loaded.model, state.selectedImageId));
      state.selectImage(null);
    } else if (state.selectedRegionId !== null) {
      state.updateModel(
        deleteRegion(state.loaded.model, state.selectedRegionId),
      );
      state.selectRegion(null);
    }
  }

  async function copySelected() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    const model = state.loaded.model;
    let payload: ClipboardObject | null = null;

    if (state.multiSelection.length > 0) {
      const items = selectionItems(model, state.multiSelection);
      if (items.length > 0) payload = { kind: "objects", items };
    } else if (state.selectedTableId !== null) {
      const table = model.tables.find((t) => t.id === state.selectedTableId);
      if (table) payload = { kind: "table", data: table };
    } else if (state.selectedNoteId !== null) {
      const note = model.notes.find((n) => n.id === state.selectedNoteId);
      if (note) payload = { kind: "note", data: note };
    } else if (state.selectedRegionId !== null) {
      const region = model.regions.find((r) => r.id === state.selectedRegionId);
      if (region) payload = { kind: "region", data: region };
    } else if (state.selectedImageId !== null) {
      const image = model.images.find((i) => i.id === state.selectedImageId);
      if (image) payload = { kind: "image", data: image };
    }
    if (!payload) return;
    try {
      await copyText(JSON.stringify(payload));
      setSaveInfo("Copied to clipboard.");
    } catch (e) {
      setError(String(e));
    }
  }

  async function cutSelected() {
    await copySelected();
    deleteSelected();
  }

  async function pasteClipboard() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    try {
      const text = await readClipboardText();
      if (!text) return;
      const payload = JSON.parse(text) as ClipboardObject;
      const model = state.loaded.model;

      if (payload.kind === "objects") {
        let next = model;
        let lastTable: number | null = null;
        let lastNote: number | null = null;
        let lastRegion: number | null = null;
        let lastImage: number | null = null;
        for (const item of payload.items) {
          switch (item.kind) {
            case "table":
              next = pasteTable(next, item.data);
              lastTable = next.tables[next.tables.length - 1].id;
              break;
            case "note":
              next = pasteNote(next, item.data);
              lastNote = next.notes[next.notes.length - 1].id;
              break;
            case "region":
              next = pasteRegion(next, item.data);
              lastRegion = next.regions[next.regions.length - 1].id;
              break;
            case "image":
              next = pasteImage(next, item.data);
              lastImage = next.images[next.images.length - 1].id;
              break;
          }
        }
        state.updateModel(next);
        state.setMultiSelection([]);
        if (lastTable !== null) state.selectTable(lastTable);
        else if (lastNote !== null) state.selectNote(lastNote);
        else if (lastRegion !== null) state.selectRegion(lastRegion);
        else if (lastImage !== null) state.selectImage(lastImage);
        setSaveInfo("Pasted from clipboard.");
        return;
      }

      switch (payload.kind) {
        case "table": {
          const next = pasteTable(model, payload.data);
          state.updateModel(next);
          state.selectTable(next.tables[next.tables.length - 1].id);
          break;
        }
        case "note": {
          const next = pasteNote(model, payload.data);
          state.updateModel(next);
          state.selectNote(next.notes[next.notes.length - 1].id);
          break;
        }
        case "region": {
          const next = pasteRegion(model, payload.data);
          state.updateModel(next);
          state.selectRegion(next.regions[next.regions.length - 1].id);
          break;
        }
        case "image": {
          const next = pasteImage(model, payload.data);
          state.updateModel(next);
          state.selectImage(next.images[next.images.length - 1].id);
          break;
        }
        default:
          setError("Clipboard does not contain a DBDRust object.");
          return;
      }
      setSaveInfo("Pasted from clipboard.");
    } catch {
      setError("Clipboard does not contain a DBDRust object.");
    }
  }

  function selectAll() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    const model = state.loaded.model;
    const ids = [
      ...model.tables.map((t) => String(t.id)),
      ...model.relations.map((r) => `rel-${r.id}`),
      ...model.notes.map((n) => `note-${n.id}`),
      ...model.images.map((i) => `image-${i.id}`),
      ...model.regions.map((r) => `region-${r.id}`),
    ];
    state.setMultiSelection(ids);
    state.selectTable(null);
  }

  const actions = useRef({
    save: handleSave,
    open: handleOpen,
    del: deleteSelected,
    copy: copySelected,
    cut: cutSelected,
    paste: pasteClipboard,
    selectAll,
  });
  actions.current = {
    save: handleSave,
    open: handleOpen,
    del: deleteSelected,
    copy: copySelected,
    cut: cutSelected,
    paste: pasteClipboard,
    selectAll,
  };

  useEffect(() => {
    setEditingTableId(null);
  }, [activeIndex]);

  useEffect(() => {
    if (activeTool !== "new-image") setPendingImage(null);
  }, [activeTool]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const mod = event.ctrlKey || event.metaKey;
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (mod && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void actions.current.save();
        return;
      }
      if (mod && event.key.toLowerCase() === "o") {
        event.preventDefault();
        void actions.current.open();
        return;
      }
      if (typing) return;

      if (mod && event.key === "Tab" && !event.shiftKey) {
        event.preventDefault();
        const state = useModelStore.getState();
        if (state.loaded) {
          state.setWorkMode(state.workMode === "design" ? "query" : "design");
        }
        return;
      }

      if (mod && event.key.toLowerCase() === "c") {
        event.preventDefault();
        void actions.current.copy();
        return;
      }
      if (mod && event.key.toLowerCase() === "x") {
        event.preventDefault();
        void actions.current.cut();
        return;
      }
      if (mod && event.key.toLowerCase() === "v") {
        event.preventDefault();
        void actions.current.paste();
        return;
      }
      if (mod && event.key.toLowerCase() === "a") {
        event.preventDefault();
        actions.current.selectAll();
        return;
      }

      const state = useModelStore.getState();
      if (mod && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (mod && event.key.toLowerCase() === "y") {
        event.preventDefault();
        state.redo();
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        actions.current.del();
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasSelection =
    multiSelection.length > 0 ||
    selectedTableId !== null ||
    selectedRelationId !== null ||
    selectedNoteId !== null ||
    selectedImageId !== null ||
    selectedRegionId !== null;

  const canCopy =
    multiSelection.length > 0 ||
    selectedTableId !== null ||
    selectedNoteId !== null ||
    selectedImageId !== null ||
    selectedRegionId !== null;

  const level = (value: ColumnLevel) => ({
    label:
      value === "entity"
        ? "Entity Level"
        : value === "pk"
          ? "Primary Key Level"
          : value === "attribute"
            ? "Attribute Level"
            : "Physical Schema Level",
    checked: display.columnLevel === value,
    onClick: () => updateDisplay({ columnLevel: value }),
  });

  const menus: Menu[] = [
    {
      label: "File",
      items: [
        { label: "New", enabled: false },
        { label: "Open...", shortcut: "Ctrl+O", onClick: handleOpen },
        {
          label: "Open from Database...",
          onClick: () => setDbStorageOpen(true),
          enabled: !busy,
        },
        { label: "Open recent", enabled: false },
        { separator: true },
        {
          label: "Add / Link Model",
          onClick: handleAddModel,
          enabled: !!loaded && !busy,
        },
        { separator: true },
        { label: "Save", shortcut: "Ctrl+S", onClick: handleSave, enabled: !!loaded },
        { label: "Save As...", enabled: false },
        {
          label: "Save in Database...",
          onClick: () => setDbStorageOpen(true),
          enabled: !!loaded && !busy,
        },
        { label: "Close", onClick: clear, enabled: !!loaded },
        {
          label: "Close All",
          onClick: closeAll,
          enabled: documents.length > 0,
        },
        { separator: true },
        {
          label: "Export",
          items: [
            {
              label: "SQL Create Script...",
              enabled: !!loaded,
              onClick: () => setExportMode("creates"),
            },
            {
              label: "SQL Drop Script...",
              enabled: !!loaded,
              onClick: () => setExportMode("drops"),
            },
            {
              label: "SQL Optimize Table Script...",
              enabled: !!loaded,
              onClick: () => setExportMode("optimize"),
            },
            {
              label: "SQL Repair Table Script...",
              enabled: !!loaded,
              onClick: () => setExportMode("repair"),
            },
            { separator: true },
            {
              label: "Save Model as Image...",
              onClick: handleExportImage,
              enabled: !!loaded && !busy,
            },
            {
              label: "Export PDF...",
              onClick: handleExportPdf,
              enabled: !!loaded && !busy,
            },
            { label: "Export Selected Objects as Image...", enabled: false },
          ],
        },
        {
          label: "Import",
          items: [{ label: "Import ERwin 4.1 XML Model", enabled: false }],
        },
        { separator: true },
        { label: "Page Setup...", enabled: false },
        {
          label: "Print...",
          onClick: () => window.print(),
          enabled: !!loaded,
        },
        { separator: true },
        { label: "Exit", enabled: false },
      ],
    },
    {
      label: "Edit",
      items: [
        {
          label: "Undo",
          shortcut: "Ctrl+Z",
          onClick: undo,
          enabled: !!loaded && past.length > 0,
        },
        {
          label: "Redo",
          shortcut: "Ctrl+Shift+Z",
          onClick: redo,
          enabled: !!loaded && future.length > 0,
        },
        { separator: true },
        {
          label: "Copy",
          shortcut: "Ctrl+C",
          onClick: copySelected,
          enabled: canCopy,
        },
        { label: "Copy selected Objects as Image", enabled: false },
        {
          label: "Cut",
          shortcut: "Ctrl+X",
          onClick: cutSelected,
          enabled: canCopy,
        },
        {
          label: "Paste",
          shortcut: "Ctrl+V",
          onClick: pasteClipboard,
          enabled: !!loaded,
        },
        { separator: true },
        {
          label: "Delete",
          shortcut: "Del",
          onClick: deleteSelected,
          enabled: hasSelection,
        },
        {
          label: "Select All",
          shortcut: "Ctrl+A",
          onClick: selectAll,
          enabled: !!loaded,
        },
        { separator: true },
        {
          label: "Center Model",
          onClick: () => viewport?.fitView(),
          enabled: !!loaded && viewport !== null,
        },
      ],
    },
    {
      label: "Display",
      items: [
        {
          label: "Design Mode",
          checked: workMode === "design",
          onClick: () => setWorkMode("design"),
        },
        {
          label: "Query Mode",
          checked: workMode === "query",
          onClick: () => setWorkMode("query"),
        },
        { separator: true },
        {
          label: "Notation",
          items: [
            { label: "EER", enabled: false },
            { label: "EER [1,n]", enabled: false },
            { label: "Traditional (Erwin)", enabled: false },
          ],
        },
        {
          label: "Columns",
          items: [
            level("entity"),
            level("pk"),
            level("attribute"),
            level("physical"),
            { separator: true },
            { label: "Show Foreign Keys", enabled: false },
          ],
        },
        {
          label: "Table Indices",
          items: [
            {
              label: "List Table Indices",
              checked: display.showIndices,
              onClick: () => updateDisplay({ showIndices: !display.showIndices }),
            },
          ],
        },
        { separator: true },
        {
          label: "Display Relation Names",
          checked: display.showRelationNames,
          onClick: () =>
            updateDisplay({ showRelationNames: !display.showRelationNames }),
        },
        {
          label: "Display Page Grid",
          checked: display.showPageGrid,
          onClick: () =>
            updateDisplay({ showPageGrid: !display.showPageGrid }),
        },
      ],
    },
    {
      label: "Database",
      items: [
        { label: "Connect to Database...", enabled: false },
        { label: "Disconnect from Database", enabled: false },
        { separator: true },
        {
          label: "Database Synchronisation...",
          onClick: () => handleSync(false),
          enabled: !!loaded && !busy,
        },
        {
          label: "Synchronise (drop extra tables)...",
          onClick: () => handleSync(true),
          enabled: !!loaded && !busy,
        },
        {
          label: "Reverse Engineering...",
          onClick: handleReverseEngineering,
          enabled: !busy,
        },
        {
          label: "Connect to MySQL...",
          onClick: () => setMysqlDialog("connect"),
          enabled: !busy,
        },
        {
          label: "Manage Connections...",
          onClick: handleOpenConnections,
          enabled: !busy,
        },
        {
          label: "Reverse Engineering (MySQL)...",
          onClick: () => setMysqlDialog("reverse"),
          enabled: !busy,
        },
        {
          label: "Synchronise MySQL...",
          onClick: () => handleSyncMysql(false),
          enabled: !!loaded && !busy,
        },
        {
          label: "Synchronise MySQL (drop extra tables)...",
          onClick: () => handleSyncMysql(true),
          enabled: !!loaded && !busy,
        },
        {
          label: "Connect ODBC...",
          onClick: () => setOdbcDialog("connect"),
          enabled: !busy,
        },
        {
          label: "Reverse Engineering (ODBC)...",
          onClick: () => setOdbcDialog("reverse"),
          enabled: !busy,
        },
      ],
    },
    {
      label: "Plugins",
      items: [
        {
          label: "HTML Report",
          onClick: handleHtmlReport,
          enabled: !!loaded && !busy,
        },
        {
          label: "DataImporter",
          onClick: () => setDataImporterOpen(true),
          enabled: !!loaded && !busy,
        },
        {
          label: "SimpleWebFront",
          onClick: handleSimpleWebFront,
          enabled: !!loaded && !busy,
        },
        { label: "Demo", enabled: false },
      ],
    },
    {
      label: "Options",
      items: [
        { label: "EER Model Options...", enabled: false },
        { separator: true },
        { label: "DBDesigner Options...", enabled: false },
      ],
    },
    {
      label: "Windows",
      items: [
        { label: "Cascade", enabled: false },
        { label: "Tile", enabled: false },
        {
          label: "Style",
          items: [
            { label: "Standard", enabled: false },
            { label: "Motif", enabled: false },
            { label: "SGI", enabled: false },
            { label: "Platinum", enabled: false },
          ],
        },
        { separator: true },
        {
          label: "Tools docked",
          checked: showTools,
          onClick: () => setShowTools((v) => !v),
        },
        { label: "Tools", enabled: false },
        {
          label: "Navigator / Info",
          checked: showInfoPalette,
          onClick: () => setShowInfoPalette((v) => !v),
        },
        {
          label: "Datatypes",
          checked: showDatatypesPalette,
          onClick: () => setShowDatatypesPalette((v) => !v),
        },
        {
          label: "DB Model",
          checked: showModelPalette,
          onClick: () => setShowModelPalette((v) => !v),
        },
        { label: "Reset Palette Positions", enabled: false },
      ],
    },
    {
      label: "Help",
      items: [
        { label: "About", onClick: () => setShowAbout(true) },
        { separator: true },
        { label: "Online documentation", enabled: false },
        { label: "Visit Homepage", enabled: false },
        { label: "Check for new versions", enabled: false },
        { label: "Submit a bug / feature request", enabled: false },
      ],
    },
  ];

  const summary = loaded ? summaryFromModel(loaded.model, loaded.summary) : null;

  return (
    <div className="app">
      <MenuBar menus={menus} />

      {documents.length > 0 && (
        <div className="doc-tabs">
          {documents.map((document, index) => (
            <div
              key={index}
              className={`doc-tab${index === activeIndex ? " active" : ""}`}
              onClick={() => switchDocument(index)}
            >
              <span className="doc-tab-name">
                {document.loaded.summary.model_name || "(untitled)"}
              </span>
              {document.dirty && (
                <span className="doc-tab-dirty" title="unsaved changes" />
              )}
              <button
                className="doc-tab-close"
                title="Close"
                onClick={(event) => {
                  event.stopPropagation();
                  closeDocument(index);
                }}
              >
                x
              </button>
            </div>
          ))}
        </div>
      )}

      {busy && <div className="info">Opening...</div>}
      {error && (
        <div className="error" role="alert">
          Error: {error}
        </div>
      )}
      {saveInfo && <div className="info">{saveInfo}</div>}

      {!loaded && (
        <main className="empty">
          <h1>Open a DBDesigner model</h1>
          <p>
            Use <strong>File → Open...</strong> to load an{" "}
            <code>.xml</code> file (e.g., <code>order.xml</code> from the original project).
          </p>
        </main>
      )}

      {loaded && summary && (
        <div className="workspace-root">
          <div className="main-row">
            {showTools && (
              <ToolsPalette
                canDelete={hasSelection}
                activeTool={activeTool}
                onPointer={() => setActiveTool("pointer")}
                onNewTable={handleAddTable}
                onNewRegion={handleAddRegion}
                onNewNote={handleAddNote}
                onNewImage={handleAddImage}
                onDelete={deleteSelected}
                activeRelationKind={activeRelationKind}
                onSelectRelationKind={handleSelectRelationKind}
                onZoomIn={() => viewport?.zoomIn()}
                onZoomOut={() => viewport?.zoomOut()}
                onFitView={() => viewport?.fitView()}
              />
            )}

            <div className="canvas-column">
              <DiagramCanvas
                onEditTable={(id) => {
                  useModelStore.getState().selectTable(id);
                  setEditingTableId(id);
                }}
                onPlace={handlePlace}
                pendingImage={pendingImage}
              />
            </div>

            <div className="right-column">
              {showModelPalette && (
                <ModelPalette
                  model={loaded.model}
                  selectedTableId={selectedTableId}
                  onSelectTable={(id) => useModelStore.getState().selectTable(id)}
                />
              )}
              {showInfoPalette && <InfoPalette loaded={loaded} />}
              {showDatatypesPalette && (
                <DatatypesPalette
                  model={loaded.model}
                  selectedDatatypeId={selectedDatatypeId}
                />
              )}
              <div className="editor-slot">
                {selectedDatatypeId !== null ? (
                  <DatatypeEditor />
                ) : selectedTableId !== null ? (
                  <aside className="sidebar">
                    <div className="sidebar-empty">
                      Double-click the table to open the Table Editor.
                    </div>
                  </aside>
                ) : selectedRelationId !== null ? (
                  <RelationEditor />
                ) : selectedNoteId !== null ? (
                  <NoteEditor />
                ) : selectedImageId !== null ? (
                  <ImageEditor />
                ) : selectedRegionId !== null ? (
                  <RegionEditor />
                ) : (
                  <aside className="sidebar">
                    <div className="sidebar-empty">
                      Select a table, relation, note, image, or region.
                    </div>
                  </aside>
                )}
              </div>
            </div>
          </div>

          {workMode === "query" && (
            <QueryPanel
              path={sqlitePath}
              onPick={handlePickSqlite}
              mysqlUrl={mysqlUrl}
              onPickMysql={() => setMysqlDialog("connect")}
              odbcUrl={odbcUrl}
              onPickOdbc={() => setOdbcDialog("connect")}
            />
          )}

          <StatusBar summary={summary} dirty={dirty} />
        </div>
      )}

      {exportMode && loaded && (
        <ExportSqlDialog
          model={loaded.model}
          mode={exportMode}
          onClose={() => setExportMode(null)}
        />
      )}
      {showAbout && <AboutDialog onClose={() => setShowAbout(false)} />}

      {dbStorageOpen && (
        <DatabaseStorageDialog
          initialPath={sqlitePath}
          onClose={() => setDbStorageOpen(false)}
        />
      )}

      {dataImporterOpen && loaded && (
        <DataImporterDialog
          model={loaded.model}
          onClose={() => setDataImporterOpen(false)}
        />
      )}

      {connectionsOpen && (
        <ConnectionsDialog
          connections={connections}
          onUse={handleUseConnection}
          onAddSqlite={() => void handleAddSqliteConnection()}
          onAddMysql={() => setMysqlDialog("save")}
          onAddOdbc={() => setOdbcDialog("save")}
          onDelete={handleDeleteConnection}
          onClose={() => setConnectionsOpen(false)}
        />
      )}

      {mysqlDialog && (
        <MysqlConnectionDialog
          title={
            mysqlDialog === "reverse"
              ? "Reverse Engineering (MySQL)"
              : mysqlDialog === "save"
                ? "Add MySQL connection"
                : "MySQL connection"
          }
          onConnect={
            mysqlDialog === "reverse"
              ? handleMysqlReverse
              : mysqlDialog === "save"
                ? handleMysqlSaveConnection
                : handleMysqlConnect
          }
          onClose={() => setMysqlDialog(null)}
        />
      )}

      {odbcDialog && (
        <OdbcConnectionDialog
          title={
            odbcDialog === "reverse"
              ? "Reverse Engineering (ODBC)"
              : odbcDialog === "save"
                ? "Add ODBC connection"
                : "ODBC connection"
          }
          onConnect={
            odbcDialog === "reverse"
              ? handleOdbcReverse
              : odbcDialog === "save"
                ? handleOdbcSave
                : handleOdbcConnect
          }
          onClose={() => setOdbcDialog(null)}
        />
      )}

      {editingTableId !== null && loaded && (
        <TableEditor
          tableId={editingTableId}
          onClose={() => setEditingTableId(null)}
        />
      )}
    </div>
  );
}
