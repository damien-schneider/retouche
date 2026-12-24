import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

import { onPageLayoutChange } from "../../dots/page-layout";
import { presence } from "../../motion/presence";
import { settledSize } from "../../motion/settled-size";
import { cardPlacement } from "../aim/card-position";
import { onViewportChange, visibleViewport } from "../aim/visible-viewport";

const FIELD_MAX_HEIGHT = 94;

function fitField(field: HTMLTextAreaElement): void {
  field.style.height = "auto";
  field.style.height = `${Math.min(field.scrollHeight, FIELD_MAX_HEIGHT)}px`;
}

interface CardPlace {
  /** Height at the bottom of the screen the card stays clear of. */
  bottomRoom?: number | undefined;
  element: Element;
  layerRef: RefObject<HTMLElement | null>;
}

function useCardPlacement({
  bottomRoom = 0,
  element,
  layerRef,
}: CardPlace): RefObject<HTMLFormElement | null> {
  const formRef = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    const form = formRef.current;
    const layer = layerRef.current;
    if (!(form && layer)) {
      return;
    }
    const departs = presence(form);
    const place = () => {
      const view = visibleViewport();
      const { anchor, left, maxHeight, maxWidth, side, top } = cardPlacement(
        element.getBoundingClientRect(),
        { ...view, height: view.height - bottomRoom },
        {
          settled: settledSize(form),
          shown: { height: form.offsetHeight, width: form.offsetWidth },
        }
      );
      layer.dataset.anchor = anchor;
      const origin = layer.getBoundingClientRect();
      form.style.maxHeight = `${maxHeight}px`;
      form.style.maxWidth = `${maxWidth}px`;
      form.style.translate = `${left - origin.left}px ${top - origin.top}px`;
      form.dataset.side = side;
    };
    place();
    const resizes =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    resizes?.observe(form);
    const stopLayout = onPageLayoutChange(place);
    const stopViewport = onViewportChange(place);
    return () => {
      resizes?.disconnect();
      stopLayout();
      stopViewport();
      departs?.();
    };
  }, [bottomRoom, element, layerRef]);
  return formRef;
}

function useFocusedField(): RefObject<HTMLTextAreaElement | null> {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) {
      return;
    }
    fitField(field);
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);
  return fieldRef;
}

interface NoteFieldProps {
  draft: string;
  onDraft: (draft: string) => void;
  onKey: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder: string;
}

function NoteField({ draft, onDraft, onKey, placeholder }: NoteFieldProps) {
  const fieldRef = useFocusedField();
  return (
    <textarea
      aria-label="Note"
      className="dt-note-field"
      onChange={(event) => {
        fitField(event.target);
        onDraft(event.target.value);
      }}
      onKeyDown={onKey}
      placeholder={placeholder}
      ref={fieldRef}
      rows={1}
      value={draft}
    />
  );
}

/** A field beside `element` on the page. `children` go in the sheet under it. */
export function NoteForm({
  actions,
  bottomRoom,
  children,
  element,
  layerRef,
  onSubmit,
  subject,
  ...field
}: CardPlace &
  NoteFieldProps & {
    actions: ReactNode;
    children: ReactNode;
    onSubmit: () => void;
    subject: string;
  }) {
  const formRef = useCardPlacement({ bottomRoom, element, layerRef });
  return (
    <form
      aria-label={`Note on ${subject}`}
      className="dt-note"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      ref={formRef}
    >
      <div className="dt-note-composer glass">
        <NoteField {...field} />
        {actions}
      </div>
      {children}
    </form>
  );
}
