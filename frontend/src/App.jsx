import React, { useMemo, useState } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { PreferencesProvider, usePreferences } from "./context/PreferencesContext";
import { ToastProvider } from "./context/ToastContext";
import { SyncProvider } from "./context/SyncContext";
import { PlayerProvider, usePlayer } from "./context/PlayerContext";
import { ThemeProvider } from "./context/ThemeContext";
import { LAUNCH_TABS } from "./data/preferencesSchema";

// Shell & Player
import TitleBar from "./components/TitleBar";
import AppSidebarDrawer from "./components/AppSidebarDrawer";
import UnifiedPlayerSheet from "./components/player/UnifiedPlayerSheet";

// Core Screens
import SetupScreen from "./pages/SetupScreen";
import HomeScreen from "./pages/HomeScreen";
import SearchScreen from "./pages/SearchScreen";
import LibraryScreen from "./pages/LibraryScreen";

// Detail & Feature Screens
import AlbumDetailScreen from "./pages/AlbumDetailScreen";
import ArtistDetailScreen from "./pages/ArtistDetailScreen";
import GenreDetailScreen from "./pages/GenreDetailScreen";
import PlaylistDetailScreen from "./pages/PlaylistDetailScreen";
import DailyMixScreen from "./pages/DailyMixScreen";
import RecentlyPlayedScreen from "./pages/RecentlyPlayedScreen";
import StatsScreen from "./pages/StatsScreen";
import MashupScreen from "./pages/MashupScreen";
import EqualizerScreen from "./pages/EqualizerScreen";
import EditTransitionScreen from "./pages/EditTransitionScreen";

// Settings & Diagnostics Subtree
import SettingsScreen from "./pages/SettingsScreen";
import VibesSettingsScreen from "./pages/VibesSettingsScreen";
import SettingsCategoryScreen from "./pages/SettingsCategoryScreen";
import {
  AboutScreen,
  ArtistSettingsScreen,
  DelimiterConfigScreen,
  DeviceCapabilitiesScreen,
  EasterEggScreen,
  ExperimentalSettingsScreen,
  NavBarCornerRadiusScreen,
  OpenSourceLicensesScreen,
  PaletteStyleSettingsScreen,
  WordDelimiterConfigScreen,
} from "./pages/SettingsSubScreens";

function LaunchRootPage() {
  const { prefs } = usePreferences();
  const initialElement = useMemo(() => {
    switch (prefs.launchTab) {
      case LAUNCH_TABS.SEARCH:
        return <SearchScreen />;
      case LAUNCH_TABS.LIBRARY:
        return <LibraryScreen />;
      case LAUNCH_TABS.HOME:
      default:
        return <HomeScreen />;
    }
  }, [prefs.launchTab]);

  return initialElement;
}

function ThemeBridge({ children }) {
  const { currentTrack } = usePlayer();
  return <ThemeProvider currentTrack={currentTrack}>{children}</ThemeProvider>;
}

function MainAppShell() {
  const { prefs, isLoaded } = usePreferences();
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (!isLoaded) {
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        style={{ backgroundColor: "var(--m3-bg)", color: "var(--m3-on-surface)" }}
      >
        <div className="flex flex-col items-center gap-3">
          <img
            src="/logo_w.jpg"
            alt="Vibes Player"
            className="w-16 h-16 rounded-2xl object-cover shadow-xl"
          />
          <p className="text-sm font-bold opacity-75">Loading Vibes Player...</p>
        </div>
      </div>
    );
  }

  return (
    <HashRouter>
      <div
        className={`w-full h-full flex flex-col overflow-hidden relative ${
          prefs.disableBlurAllOver ? "no-blur-all-over" : ""
        }`}
        style={{
          backgroundColor: "var(--m3-bg)",
          color: "var(--m3-on-surface)",
        }}
      >
        <TitleBar
          onOpenDrawer={() => prefs.initialSetupDone && setDrawerOpen(true)}
          showNavigation={Boolean(prefs.initialSetupDone)}
        />

        {!prefs.initialSetupDone ? (
          <div className="flex-1 overflow-hidden">
            <SetupScreen />
          </div>
        ) : (
          <>
            <AppSidebarDrawer
              open={drawerOpen}
              onClose={() => setDrawerOpen(false)}
            />

            <main
              className={`flex-1 overflow-y-auto ${
                prefs.showScrollbar === false ? "no-scrollbar" : "custom-scrollbar"
              }`}
            >
              <Routes>
                <Route path="/" element={<LaunchRootPage />} />
                <Route path="/home" element={<HomeScreen />} />
                <Route path="/search" element={<SearchScreen />} />
                <Route path="/library" element={<LibraryScreen />} />

                <Route path="/album/:id" element={<AlbumDetailScreen />} />
                <Route path="/artist/:id" element={<ArtistDetailScreen />} />
                <Route path="/genre/:id" element={<GenreDetailScreen />} />
                <Route path="/playlist/:id" element={<PlaylistDetailScreen />} />

                <Route path="/daily-mix" element={<DailyMixScreen />} />
                <Route path="/recently-played" element={<RecentlyPlayedScreen />} />
                <Route path="/stats" element={<StatsScreen />} />
                <Route path="/dj-space" element={<MashupScreen />} />
                <Route path="/equalizer" element={<EqualizerScreen />} />
                <Route path="/transitions" element={<EditTransitionScreen />} />

                <Route path="/settings" element={<SettingsScreen />} />
                <Route path="/settings/vibes" element={<VibesSettingsScreen />} />
                <Route path="/settings/category/:categoryId" element={<SettingsCategoryScreen />} />
                <Route path="/settings/palette-style" element={<PaletteStyleSettingsScreen />} />
                <Route path="/settings/experimental" element={<ExperimentalSettingsScreen />} />
                <Route path="/settings/navbar-corner-radius" element={<NavBarCornerRadiusScreen />} />
                <Route path="/settings/artists" element={<ArtistSettingsScreen />} />
                <Route path="/settings/delimiters" element={<DelimiterConfigScreen />} />
                <Route path="/settings/word-delimiters" element={<WordDelimiterConfigScreen />} />

                <Route path="/device-capabilities" element={<DeviceCapabilitiesScreen />} />
                <Route path="/about" element={<AboutScreen />} />
                <Route path="/open-source-licenses" element={<OpenSourceLicensesScreen />} />
                <Route path="/easter-egg" element={<EasterEggScreen />} />

                <Route path="*" element={<Navigate to="/home" replace />} />
              </Routes>
            </main>

            <UnifiedPlayerSheet />
          </>
        )}
      </div>
    </HashRouter>
  );
}

export default function App() {
  return (
    <PreferencesProvider>
      <ToastProvider>
        <SyncProvider>
          <PlayerProvider>
            <ThemeBridge>
              <MainAppShell />
            </ThemeBridge>
          </PlayerProvider>
        </SyncProvider>
      </ToastProvider>
    </PreferencesProvider>
  );
}
