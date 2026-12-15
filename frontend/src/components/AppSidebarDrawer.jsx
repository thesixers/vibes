import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  Cloud,
  Disc3,
  Home,
  Settings,
  Sliders,
  Sparkles,
  X,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

const PRIMARY_ITEMS = [
  { label: "Home", route: "/home", icon: Home },
  { label: "Equalizer", route: "/equalizer", icon: Sliders },
  { label: "Stats", route: "/stats", icon: BarChart3 },
  { label: "Daily Mix", route: "/daily-mix", icon: Sparkles },
  { label: "DJ Space", route: "/dj-space", icon: Disc3 },
  { label: "Vibes Sync", route: "/settings/vibes", icon: Cloud },
];

export default function AppSidebarDrawer({ open, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();

  const go = (route) => {
    navigate(route);
    onClose?.();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex"
        >
          <motion.aside
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-[300px] h-full rounded-r-[28px] p-4 flex flex-col shadow-2xl border-r"
            style={{
              backgroundColor: "var(--m3-surface-container-low)",
              borderColor: "var(--m3-outline-variant)",
              color: "var(--m3-on-surface)",
            }}
          >
            {/* Header matching AppSidebarDrawer.kt */}
            <div className="px-2 py-5 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-extrabold font-display-expressive">
                  Vibes Player
                </h2>
                <p
                  className="text-xs mt-1"
                  style={{ color: "var(--m3-on-surface-variant)" }}
                >
                  Local Music &amp; Vibes Cloud
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
                style={{ color: "var(--m3-on-surface-variant)" }}
              >
                <X size={16} />
              </button>
            </div>

            <div
              className="h-px mb-3"
              style={{ backgroundColor: "color-mix(in srgb, var(--m3-outline-variant) 55%, transparent)" }}
            />

            {/* Main Destinations */}
            <nav className="space-y-1 flex-1 overflow-y-auto no-scrollbar">
              {PRIMARY_ITEMS.map(({ label, route, icon: Icon }) => {
                const selected = location.pathname === route;
                return (
                  <button
                    key={route}
                    type="button"
                    onClick={() => go(route)}
                    className="w-full px-4 py-3 rounded-2xl flex items-center gap-3.5 text-sm font-semibold transition-colors cursor-pointer"
                    style={{
                      backgroundColor: selected
                        ? "var(--m3-primary-container)"
                        : "transparent",
                      color: selected
                        ? "var(--m3-on-primary-container)"
                        : "var(--m3-on-surface-variant)",
                    }}
                  >
                    <Icon size={19} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div
              className="h-px my-3"
              style={{ backgroundColor: "color-mix(in srgb, var(--m3-outline-variant) 55%, transparent)" }}
            />

            {/* Settings at bottom (matching AppSidebarDrawer.kt) */}
            <button
              type="button"
              onClick={() => go("/settings")}
              className="w-full px-4 py-3 mb-2 rounded-2xl flex items-center gap-3.5 text-sm font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor: location.pathname.startsWith("/settings") && location.pathname !== "/settings/vibes"
                  ? "var(--m3-primary-container)"
                  : "transparent",
                color: location.pathname.startsWith("/settings") && location.pathname !== "/settings/vibes"
                  ? "var(--m3-on-primary-container)"
                  : "var(--m3-on-surface-variant)",
              }}
            >
              <Settings size={19} />
              <span>Settings</span>
            </button>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
