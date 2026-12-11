import { create } from "zustand";
import type { LoadedModel, Model } from "../types/model";

export type ColumnLevel = "entity" | "pk" | "attribute" | "physical";
export type Notation = "eer" | "eer_intervals" | "traditional" | "crowsfoot";
export type WorkMode = "design" | "query";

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

interface ModelState extends Selection {
  loaded: LoadedModel | null;
  dirty: boolean;
  error: string | null;
  past: Model[];
  future: Model[];
  display: DisplayOptions;
  multiSelection: string[];
  viewport: ViewportActions | null;
  activeRelationKind: number;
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
  setWorkMode: (mode: WorkMode) => void;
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

export const useModelStore = create<ModelState>((set) => ({
  loaded: null,
  dirty: false,
  error: null,
  past: [],
  future: [],
  display: defaultDisplay,
  multiSelection: [],
  viewport: null,
  activeRelationKind: 1,
  workMode: "design",
  ...noSelection,
  setLoaded: (loaded) =>
    set({
      loaded,
      dirty: false,
      error: null,
      past: [],
      future: [],
      multiSelection: [],
      ...noSelection,
    }),
  updateModel: (model) =>
    set((state) => {
      if (!state.loaded) return {};
      const past = [...state.past, state.loaded.model].slice(-HISTORY_LIMIT);
      return {
        loaded: { ...state.loaded, model },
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
      return {
        loaded: { ...state.loaded, model: previous },
        past,
        future: [state.loaded.model, ...state.future],
        dirty: past.length > 0,
        error: null,
      };
    }),
  redo: () =>
    set((state) => {
      if (!state.loaded || state.future.length === 0) return {};
      const next = state.future[0];
      return {
        loaded: { ...state.loaded, model: next },
        past: [...state.past, state.loaded.model].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        dirty: true,
        error: null,
      };
    }),
  markSaved: (xml) =>
    set((state) =>
      state.loaded
        ? {
            loaded: { ...state.loaded, xml },
            dirty: false,
            past: [],
            future: [],
          }
        : {},
    ),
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
  setWorkMode: (mode) => set({ workMode: mode }),
  selectTable: (id) => set({ ...noSelection, selectedTableId: id }),
  selectRelation: (id) => set({ ...noSelection, selectedRelationId: id }),
  selectNote: (id) => set({ ...noSelection, selectedNoteId: id }),
  selectImage: (id) => set({ ...noSelection, selectedImageId: id }),
  selectRegion: (id) => set({ ...noSelection, selectedRegionId: id }),
  selectDatatype: (id) => set({ ...noSelection, selectedDatatypeId: id }),
  setError: (error) => set({ error }),
  clear: () =>
    set({
      loaded: null,
      dirty: false,
      error: null,
      past: [],
      future: [],
      multiSelection: [],
      workMode: "design",
      ...noSelection,
    }),
}));
