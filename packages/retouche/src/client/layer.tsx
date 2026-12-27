import type { ReactNode } from "react";

import { PageLayer } from "./dots/page-layer";
import { callSiteKey } from "./fiber/call-sites";
import { Panel, type PanelHandles } from "./panel/panel";
import { PanelBody } from "./panel/panel-body";
import {
  BACK_TO_OVERRIDES_NAME,
  type Crumb,
  PanelHead,
  type Stepper,
} from "./panel/panel-head";
import { PropertyLenses } from "./panel/property-lenses";
import { ViewSwitch } from "./panel/view-switch";
import { PickToggle } from "./picker/pick-toggle";
import { PickerOverlay } from "./picker/picker-overlay";
import { ReleaseTag } from "./release/release-tag";
import { useNewerRelease } from "./release/use-newer-release";
import { drawFlashes } from "./renders/flashes/draw-flashes";
import { RendersFooter } from "./renders/footer/renders-footer";
import { type DevRouteState, useDevRoute } from "./route/use-dev-route";
import { OverlayRoot } from "./shell/portal/overlay-root";
import { ShadowPortal } from "./shell/portal/shadow-portal";
import { CONTENT_STYLES } from "./styles/content-styles";
import { DOTS_STYLES } from "./styles/dots-styles";
import { INSPECTOR_STYLES } from "./styles/inspector-styles";
import { NOTES_STYLES } from "./styles/notes-styles";
import { PANEL_STYLES } from "./styles/panel-styles";
import { PICKER_STYLES } from "./styles/picker-styles";
import { SURFACE_STYLES } from "./styles/surface-styles";
import { REDUCED_MOTION_STYLES, TOKEN_STYLES } from "./styles/tokens";
import { DotsToggle, PinToggle } from "./surface/dock-controls";
import { DockedSurface } from "./surface/docked-surface";
import { findingsFace } from "./surface/findings-face";
import type { GripProps } from "./surface/gestures/use-snap-drag";
import { Toolbar } from "./surface/toolbar";
import { type Dock, useDock } from "./surface/use-dock";
import { ThemeToggle } from "./theme/theme-toggle";
import { type ThemeChoice, useTheme } from "./theme/use-theme";
import { useLayerConfig } from "./use-layer-config";
import { layerKeys } from "./use-layer-keys";
import { type LayerState, useLayerState } from "./use-layer-state";
import { FEEDBACK_RUN_STYLES } from "./voice/feedback-run-styles";
import { VoicePageLayer } from "./voice/page/voice-page-layer";
import { RECORDER_STYLES } from "./voice/recorder-styles";
import { useVoice } from "./voice/use-voice";
import { NextRunTool } from "./voice/view/sent/next-run";
import { voiceCrumb } from "./voice/view/spots/voice-head";
import { VoiceSpotView } from "./voice/view/spots/voice-spot-view";
import type { Voice } from "./voice/voice";
import { VoiceToggle } from "./voice/voice-toggle";

const STYLES = [
  TOKEN_STYLES,
  SURFACE_STYLES,
  PANEL_STYLES,
  CONTENT_STYLES,
  INSPECTOR_STYLES,
  DOTS_STYLES,
  PICKER_STYLES,
  NOTES_STYLES,
  RECORDER_STYLES,
  FEEDBACK_RUN_STYLES,
  REDUCED_MOTION_STYLES,
].join("\n");

function stepperOf(state: LayerState): Stepper | null {
  const { selectedSite, shownSites } = state;
  const index = selectedSite ? shownSites.indexOf(selectedSite) : -1;
  if (index === -1) {
    return null;
  }
  return { index, onStep: state.stepBy, total: shownSites.length };
}

function LayerTools({ state, voice }: { state: LayerState; voice: Voice }) {
  const { layerConfig, navigation, picker } = state;
  return (
    <>
      {layerConfig.config && (
        <>
          <DotsToggle
            areShown={state.areDotsShown}
            onToggle={state.toggleDots}
          />
          <PickToggle isPicking={picker.isPicking} onToggle={picker.toggle} />
        </>
      )}
      {voice.isOffered && (
        <VoiceToggle
          isPlaceShown={navigation.isVoice}
          onOpen={navigation.openVoice}
          place="bar"
          voice={voice}
        />
      )}
    </>
  );
}

function LayerToolbar({
  grip,
  state,
  voice,
}: {
  grip: GripProps;
  state: LayerState;
  voice: Voice;
}) {
  const { navigation, selection } = state;
  const resume =
    selection?.kind === "live" ||
    Boolean(navigation.element?.isConnected) ||
    navigation.isVoice;
  return (
    <Toolbar
      grip={grip}
      isOpen={navigation.isOpen}
      onOpen={() => {
        navigation.open({ resume });
      }}
      open={findingsFace({
        findings: state.sites.length + state.corners.length,
        hasConfigError: state.layerConfig.config === null,
      })}
    >
      <LayerTools state={state} voice={voice} />
    </Toolbar>
  );
}

function overridesCrumb(state: LayerState, update: string | null): Crumb {
  const { layerConfig, navigation, selection } = state;
  const isError = layerConfig.config === null;
  const isNested = selection !== null || navigation.element !== null;
  return {
    back: isNested
      ? { name: BACK_TO_OVERRIDES_NAME, onBack: navigation.back }
      : null,
    isError,
    stepper: stepperOf(state),
    tab: "review",
    title: isError ? "Config error" : "Overrides",
    tools: isNested ? null : <ReleaseTag update={update} />,
  };
}

function LayerPanelHead({
  route,
  state,
  voice,
}: {
  route: DevRouteState;
  state: LayerState;
  voice: Voice;
}) {
  const { layerConfig, navigation } = state;
  const update = useNewerRelease(route.kind === "ready");
  return (
    <PanelHead
      crumb={
        navigation.voiceSpot === null
          ? overridesCrumb(state, update)
          : voiceCrumb({
              onBack: navigation.back,
              onSpot: navigation.showVoiceSpot,
              spot: navigation.voiceSpot,
              tool: <NextRunTool voice={voice} />,
              voice,
            })
      }
      onClose={navigation.close}
      start={
        layerConfig.config && (
          <PickToggle
            isPicking={state.picker.isPicking}
            onToggle={state.picker.toggle}
          />
        )
      }
      tools={<ViewSwitch navigation={navigation} voice={voice} />}
    />
  );
}

function LayerLenses({ state }: { state: LayerState }) {
  if (!state.layerConfig.config || state.navigation.isVoice) {
    return null;
  }
  const { navigation } = state;
  return (
    <PropertyLenses
      active={navigation.propertyFilter}
      corners={state.corners.length}
      onFilter={(lens) => {
        if (navigation.placeId === null) {
          navigation.filterProperty(
            lens === navigation.propertyFilter ? null : lens
          );
          return;
        }
        navigation.filterProperty(lens);
        navigation.back();
      }}
      sites={state.sites}
    />
  );
}

function LayerRenders({
  dock,
  state,
  theme,
}: {
  dock: Dock;
  state: LayerState;
  theme: ThemeChoice;
}) {
  return (
    <RendersFooter
      areShown={state.areRendersShown}
      end={
        <>
          {state.layerConfig.config && (
            <DotsToggle
              areShown={state.areDotsShown}
              onToggle={state.toggleDots}
            />
          )}
          <ThemeToggle {...theme} />
        </>
      }
      onInspect={state.navigation.inspectElement}
      onToggle={state.toggleRenders}
      start={<PinToggle isPinned={dock.isPinned} onToggle={dock.togglePin} />}
    />
  );
}

interface LayerPanelProps {
  foot: ReactNode;
  handles: PanelHandles;
  head: ReactNode;
  route: DevRouteState;
  state: LayerState;
  voice: Voice;
}

function LayerBody({
  route,
  state,
  voice,
}: Omit<LayerPanelProps, "foot" | "handles" | "head">) {
  const { layerConfig, navigation, selectedSite, selection } = state;
  if (navigation.voiceSpot !== null) {
    return (
      <VoiceSpotView
        editor={route.kind === "ready" ? route.status.editor : null}
        onSpot={navigation.showVoiceSpot}
        spot={navigation.voiceSpot}
        voice={voice}
      />
    );
  }
  return (
    <PanelBody
      corners={state.shownCorners}
      element={navigation.element}
      hoveredKey={
        navigation.isOpen && state.hovered ? callSiteKey(state.hovered) : null
      }
      isHolding={state.isHolding}
      isOpen={navigation.isOpen}
      layerConfig={layerConfig}
      onHoldChange={state.setIsHolding}
      onHover={state.setHovered}
      onInspect={navigation.inspectElement}
      onSelect={state.select}
      propertyFilter={navigation.propertyFilter}
      route={route}
      selectedSite={selectedSite}
      selection={selection}
      siteNumbers={state.siteNumbers}
      sites={state.shownSites}
    />
  );
}

function LayerPanel({
  foot,
  handles,
  head,
  route,
  state,
  voice,
}: LayerPanelProps) {
  const { navigation, selectedSite, selection } = state;
  const hasPlace =
    selection !== null || navigation.element !== null || navigation.isVoice;
  return (
    <Panel
      chrome={<LayerLenses state={state} />}
      foot={foot}
      handles={handles}
      head={head}
      move={navigation.lastMove}
      view={{
        instanceId: selectedSite?.lead.id ?? navigation.picked?.id ?? null,
        isOpen: navigation.isOpen,
        isRestored: navigation.isRestored,
        placeId: hasPlace ? navigation.placeId : null,
        propertyFilter: navigation.propertyFilter,
      }}
    >
      <LayerBody route={route} state={state} voice={voice} />
    </Panel>
  );
}

function LayerSurface({
  dock,
  route,
  state,
  theme,
  voice,
}: Omit<LayerPanelProps, "foot" | "handles" | "head"> & {
  dock: Dock;
  theme: ThemeChoice;
}) {
  const { navigation } = state;
  return (
    <DockedSurface
      renderBar={(grip) => (
        <LayerToolbar grip={grip} state={state} voice={voice} />
      )}
      dock={dock}
      isOpen={navigation.isOpen}
      onClose={navigation.close}
      renderPanel={(handles) => (
        <LayerPanel
          foot={
            navigation.isVoice ? null : (
              <LayerRenders dock={dock} state={state} theme={theme} />
            )
          }
          handles={handles}
          head={<LayerPanelHead route={route} state={state} voice={voice} />}
          route={route}
          state={state}
          voice={voice}
        />
      )}
    />
  );
}

export interface LayerProps {
  config: unknown;
  rememberDotVisibility?: boolean;
  voice?: boolean;
}

export default function Layer(props: LayerProps) {
  const isVoiceOffered = props.voice !== false;
  const state = useLayerState(useLayerConfig(props), {
    isVoiceOffered,
    rememberDotVisibility: props.rememberDotVisibility,
  });
  const [route, refreshRoute] = useDevRoute(isVoiceOffered);
  const voice = useVoice({
    components: state.picker.components,
    isOffered: isVoiceOffered,
    isShown: state.navigation.isOpen && state.navigation.isVoice,
    refreshRoute,
    route,
  });
  const { navigation, selection } = state;
  const { isOpen } = navigation;
  const dock = useDock(isOpen);
  const theme = useTheme();
  return (
    <ShadowPortal styles={STYLES}>
      <OverlayRoot keys={layerKeys(state)} theme={theme.theme}>
        {state.areRendersShown && (
          <div aria-hidden="true" className="dt-flashes" ref={drawFlashes} />
        )}
        <PageLayer
          areDotsShown={state.areDotsShown}
          corners={isOpen ? state.shownCorners : state.corners}
          hovered={state.hovered}
          inspected={isOpen ? navigation.element : null}
          instances={state.instances}
          onHover={state.setHovered}
          onInspect={navigation.inspectElement}
          onSelect={state.pressDot}
          selection={isOpen ? selection : null}
          shown={isOpen ? state.shown : state.instances}
          siteNumbers={state.siteNumbers}
        />
        <VoicePageLayer voice={voice} />
        <LayerSurface
          dock={dock}
          route={route}
          state={state}
          theme={theme}
          voice={voice}
        />
        <PickerOverlay dock={dock} isPanelOpen={isOpen} picker={state.picker} />
      </OverlayRoot>
    </ShadowPortal>
  );
}
