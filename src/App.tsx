import { useEffect, useRef, useState } from "react";
import { useModelStore, type ColumnLevel } from "./state/useModelStore";
import { openModelDialog, saveModelDialog } from "./lib/tauri";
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
  summaryFromModel,
} from "./lib/modelOps";
import type { ScriptMode } from "./types/export";
import { pickImage } from "./lib/images";
import MenuBar, { type Menu } from "./components/MenuBar";
import ToolsPalette from "./components/ToolsPalette";
import ModelPalette from "./components/ModelPalette";
import StatusBar from "./components/StatusBar";
import DiagramCanvas from "./components/DiagramCanvas";
import TableEditor from "./components/TableEditor";
import RelationEditor from "./components/RelationEditor";
import NoteEditor from "./components/NoteEditor";
import ImageEditor from "./components/ImageEditor";
import RegionEditor from "./components/RegionEditor";
import ExportSqlDialog from "./components/ExportSqlDialog";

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
    loaded,
    dirty,
    error,
    selectedTableId,
    selectedRelationId,
    selectedNoteId,
    selectedImageId,
    selectedRegionId,
    past,
    future,
    display,
    setLoaded,
    markSaved,
    undo,
    redo,
    updateDisplay,
    setError,
    clear,
  } = useModelStore();

  const [busy, setBusy] = useState(false);
  const [saveInfo, setSaveInfo] = useState<string | null>(null);
  const [exportMode, setExportMode] = useState<ScriptMode | null>(null);
  const [showTools, setShowTools] = useState(true);
  const [showModelPalette, setShowModelPalette] = useState(true);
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

  function handleAddTable() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    const count = state.loaded.model.tables.length;
    const next = createTable(
      state.loaded.model,
      120 + (count % 6) * 40,
      120 + (count % 6) * 30,
    );
    state.updateModel(next);
    state.selectTable(next.tables[next.tables.length - 1].id);
  }

  function handleAddRegion() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    const count = state.loaded.model.regions.length;
    const next = createRegion(
      state.loaded.model,
      80 + (count % 5) * 30,
      80 + (count % 5) * 30,
    );
    state.updateModel(next);
    state.selectRegion(next.regions[next.regions.length - 1].id);
  }

  function handleAddNote() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
    const count = state.loaded.model.notes.length;
    const next = createNote(
      state.loaded.model,
      160 + (count % 6) * 40,
      160 + (count % 6) * 30,
    );
    state.updateModel(next);
    state.selectNote(next.notes[next.notes.length - 1].id);
  }

  async function handleAddImage() {
    try {
      const picked = await pickImage();
      if (!picked) return;
      const state = useModelStore.getState();
      if (!state.loaded) return;
      const next = createImage(state.loaded.model, picked, 160, 160);
      state.updateModel(next);
      state.selectImage(next.images[next.images.length - 1].id);
    } catch (e) {
      setError(String(e));
    }
  }

  function deleteSelected() {
    const state = useModelStore.getState();
    if (!state.loaded) return;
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

  const actions = useRef({ save: handleSave, open: handleOpen, del: deleteSelected });
  actions.current = { save: handleSave, open: handleOpen, del: deleteSelected };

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
    selectedTableId !== null ||
    selectedRelationId !== null ||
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
        { label: "Open from Database...", enabled: false },
        { label: "Open recent", enabled: false },
        { separator: true },
        { label: "Add / Link Model", enabled: false },
        { separator: true },
        { label: "Save", shortcut: "Ctrl+S", onClick: handleSave, enabled: !!loaded },
        { label: "Save As...", enabled: false },
        { label: "Save in Database...", enabled: false },
        { label: "Close", onClick: clear, enabled: !!loaded },
        { label: "Close All", enabled: false },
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
            { label: "Save Model as Image...", enabled: false },
            { label: "Export Selected Objects as Image...", enabled: false },
          ],
        },
        {
          label: "Import",
          items: [{ label: "Import ERwin 4.1 XML Model", enabled: false }],
        },
        { separator: true },
        { label: "Page Setup...", enabled: false },
        { label: "Print...", enabled: false },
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
        { label: "Copy", enabled: false },
        { label: "Copy selected Objects as Image", enabled: false },
        { label: "Cut", enabled: false },
        { label: "Paste", enabled: false },
        { separator: true },
        {
          label: "Delete",
          shortcut: "Del",
          onClick: deleteSelected,
          enabled: hasSelection,
        },
        { label: "Select All", enabled: false },
        { separator: true },
        { label: "Center Model", enabled: false },
      ],
    },
    {
      label: "Display",
      items: [
        { label: "Design Mode", checked: true, enabled: false },
        { label: "Query Mode", enabled: false },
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
        { label: "Display Page Grid", enabled: false },
      ],
    },
    {
      label: "Database",
      items: [
        { label: "Connect to Database...", enabled: false },
        { label: "Disconnect from Database", enabled: false },
        { separator: true },
        { label: "Database Synchronisation...", enabled: false },
        { label: "Reverse Engineering...", enabled: false },
      ],
    },
    {
      label: "Plugins",
      items: [
        { label: "HTML Report", enabled: false },
        { label: "DataImporter", enabled: false },
        { label: "SimpleWebFront", enabled: false },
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
        { label: "Navigator / Info", enabled: false },
        { label: "Datatypes", enabled: false },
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
                onNewTable={handleAddTable}
                onNewRegion={handleAddRegion}
                onNewNote={handleAddNote}
                onNewImage={handleAddImage}
                onDelete={deleteSelected}
              />
            )}

            <div className="canvas-column">
              <DiagramCanvas />
            </div>

            <div className="right-column">
              {showModelPalette && (
                <ModelPalette
                  model={loaded.model}
                  selectedTableId={selectedTableId}
                  onSelectTable={(id) => useModelStore.getState().selectTable(id)}
                />
              )}
              <div className="editor-slot">
                {selectedTableId !== null ? (
                  <TableEditor />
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
    </div>
  );
}
