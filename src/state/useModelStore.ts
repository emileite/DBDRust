import { create } from "zustand";
import type { LoadedModel, Model } from "../types/model";

export type ColumnLevel = "entity" | "pk" | "attribute" | "physical";
export type Notation = "eer" | "eer_intervals" | "traditional" | "crowsfoot";
export type WorkMode = "design" | "query";
export type ActiveTool =
  | "pointer"
  | "relation"
  | "new-table"
  | "new-note"
  | "new-region"
  | "new-image";

export interface DisplayOptions {
  columnLevel: ColumnLevel;
  showIndices: boolean;
  showRelationNames: boolean;
  showPageGrid: boolean;
  notation: Notation;
}

export interface ViewportActions {
  zoomIn: () => void;
  zoomOut: () => void;
  fitView: () => void;
}

export const defaultDisplay: DisplayOptions = {
  columnLevel: "physical",
  showIndices: false,
  showRelationNames: true,
  showPageGrid: false,
  notation: "eer",
};

interface Selection {
  selectedTableId: number | null;
  selectedRelationId: number | null;
  selectedNoteId: number | null;
  selectedImageId: number | null;
  selectedRegionId: number | null;
  selectedDatatypeId: number | null;
}

export interface DocumentTab {
  loaded: LoadedModel;
  dirty: boolean;
}

interface ModelState extends Selection {
  documents: DocumentTab[];
  activeIndex: number;
  loaded: LoadedModel | null;
  dirty: boolean;
  error: string | null;
  past: Model[];
  future: Model[];
  display: DisplayOptions;
  multiSelection: string[];
  viewport: ViewportActions | null;
  activeRelationKind: number;
  activeTool: ActiveTool;
  workMode: WorkMode;
  setLoaded: (loaded: LoadedModel) => void;
  updateModel: (model: Model) => void;
  undo: () => void;
  redo: () => void;
  markSaved: (xml: string) => void;
  updateDisplay: (patch: Partial<DisplayOptions>) => void;
  setMultiSelection: (ids: string[]) => void;
  toggleMultiSelection: (id: string) => void;
  setViewport: (viewport: ViewportActions) => void;
  setActiveRelationKind: (kind: number) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setWorkMode: (mode: WorkMode) => void;
  switchDocument: (index: number) => void;
  closeDocument: (index: number) => void;
  closeAll: () => void;
  selectTable: (id: number | null) => void;
  selectRelation: (id: number | null) => void;
  selectNote: (id: number | null) => void;
  selectImage: (id: number | null) => void;
  selectRegion: (id: number | null) => void;
  selectDatatype: (id: number | null) => void;
  setError: (error: string | null) => void;
  clear: () => void;
}

const HISTORY_LIMIT = 100;

const noSelection: Selection = {
  selectedTableId: null,
  selectedRelationId: null,
  selectedNoteId: null,
  selectedImageId: null,
  selectedRegionId: null,
  selectedDatatypeId: null,
};

function activated(documents: DocumentTab[], activeIndex: number) {
  const tab = documents[activeIndex];
  return {
    documents,
    activeIndex,
    loaded: tab ? tab.loaded : null,
    dirty: tab ? tab.dirty : false,
    error: null,
    past: [] as Model[],
    future: [] as Model[],
    ...noSelection,
    activeTool: "pointer" as ActiveTool,
  };
}

function updateActive(
  documents: DocumentTab[],
  activeIndex: number,
  loaded: LoadedModel,
  dirty: boolean,
): DocumentTab[] {
  return documents.map((doc, index) =>
    index === activeIndex ? { loaded, dirty } : doc,
  );
}

export const useModelStore = create<ModelState>((set) => ({
  documents: [],
  activeIndex: 0,
  loaded: null,
  dirty: false,
  error: null,
  past: [],
  future: [],
  display: defaultDisplay,
  multiSelection: [],
  viewport: null,
  activeRelationKind: 2,
  activeTool: "pointer",
  workMode: "design",
  ...noSelection,
  setLoaded: (loaded) =>
    set((state) => {
      const documents = [...state.documents, { loaded, dirty: false }];
      return activated(documents, documents.length - 1);
    }),
  updateModel: (model) =>
    set((state) => {
      if (!state.loaded) return {};
      const loaded = { ...state.loaded, model };
      const documents = updateActive(
        state.documents,
        state.activeIndex,
        loaded,
        true,
      );
      const past = [...state.past, state.loaded.model].slice(-HISTORY_LIMIT);
      return {
        documents,
        loaded,
        past,
        future: [],
        dirty: true,
        error: null,
      };
    }),
  undo: () =>
    set((state) => {
      if (!state.loaded || state.past.length === 0) return {};
      const previous = state.past[state.past.length - 1];
      const past = state.past.slice(0, -1);
      const dirty = past.length > 0;
      const loaded = { ...state.loaded, model: previous };
      const documents = updateActive(
        state.documents,
        state.activeIndex,
        loaded,
        dirty,
      );
      return {
        documents,
        loaded,
        past,
        future: [state.loaded.model, ...state.future],
        dirty,
        error: null,
      };
    }),
  redo: () =>
    set((state) => {
      if (!state.loaded || state.future.length === 0) return {};
      const next = state.future[0];
      const loaded = { ...state.loaded, model: next };
      const documents = updateActive(
        state.documents,
        state.activeIndex,
        loaded,
        true,
      );
      return {
        documents,
        loaded,
        past: [...state.past, state.loaded.model].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        dirty: true,
        error: null,
      };
    }),
  markSaved: (xml) =>
    set((state) => {
      if (!state.loaded) return {};
      const loaded = { ...state.loaded, xml };
      const documents = updateActive(
        state.documents,
        state.activeIndex,
        loaded,
        false,
      );
      return {
        documents,
        loaded,
        dirty: false,
        past: [],
        future: [],
      };
    }),
  updateDisplay: (patch) =>
    set((state) => ({ display: { ...state.display, ...patch } })),
  setMultiSelection: (ids) => set({ multiSelection: ids }),
  toggleMultiSelection: (id) =>
    set((state) => ({
      multiSelection: state.multiSelection.includes(id)
        ? state.multiSelection.filter((x) => x !== id)
        : [...state.multiSelection, id],
    })),
  setViewport: (viewport) => set({ viewport }),
  setActiveRelationKind: (kind) => set({ activeRelationKind: kind }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  setWorkMode: (mode) => set({ workMode: mode }),
  switchDocument: (index) =>
    set((state) => {
      if (
        index < 0 ||
        index >= state.documents.length ||
        index === state.activeIndex
      ) {
        return {};
      }
      return activated(state.documents, index);
    }),
  closeDocument: (index) =>
    set((state) => {
      if (index < 0 || index >= state.documents.length) return {};
      const documents = state.documents.filter((_, i) => i !== index);
      if (documents.length === 0) {
        return {
          documents: [],
          activeIndex: 0,
          loaded: null,
          dirty: false,
          error: null,
          past: [],
          future: [],
          ...noSelection,
          activeTool: "pointer",
        };
      }
      if (index === state.activeIndex) {
        return activated(documents, Math.min(index, documents.length - 1));
      }
      return {
        documents,
        activeIndex:
          index < state.activeIndex ? state.activeIndex - 1 : state.activeIndex,
      };
    }),
  closeAll: () =>
    set({
      documents: [],
      activeIndex: 0,
      loaded: null,
      dirty: false,
      error: null,
      past: [],
      future: [],
      ...noSelection,
      activeTool: "pointer",
    }),
  selectTable: (id) => set({ ...noSelection, selectedTableId: id }),
  selectRelation: (id) => set({ ...noSelection, selectedRelationId: id }),
  selectNote: (id) => set({ ...noSelection, selectedNoteId: id }),
  selectImage: (id) => set({ ...noSelection, selectedImageId: id }),
  selectRegion: (id) => set({ ...noSelection, selectedRegionId: id }),
  selectDatatype: (id) => set({ ...noSelection, selectedDatatypeId: id }),
  setError: (error) => set({ error }),
  clear: () =>
    set((state) => {
      if (state.documents.length === 0) return {};
      const documents = state.documents.filter(
        (_, i) => i !== state.activeIndex,
      );
      if (documents.length === 0) {
        return {
          documents: [],
          activeIndex: 0,
          loaded: null,
          dirty: false,
          error: null,
          past: [],
          future: [],
          ...noSelection,
          activeTool: "pointer",
        };
      }
      return activated(
        documents,
        Math.min(state.activeIndex, documents.length - 1),
      );
    }),
}));
