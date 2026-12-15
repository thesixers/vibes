import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

const icons = {
  success: <CheckCircle2 className="text-emerald-400" size={19} />,
  error: <AlertCircle className="text-rose-400" size={19} />,
  info: <Info style={{ color: "var(--m3-primary)" }} size={19} />,
};

const Toast = ({ message, type = "info", onClose }) => {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
        className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl min-w-[290px] max-w-sm shadow-2xl border backdrop-blur-xl"
        style={{
          backgroundColor: "var(--m3-surface-container-highest)",
          color: "var(--m3-on-surface)",
          borderColor: "var(--m3-outline-variant)",
        }}
      >
        <div className="flex-shrink-0">{icons[type] || icons.info}</div>

        <div className="flex-1 text-xs font-semibold leading-relaxed">
          {message}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-full opacity-70 hover:opacity-100 transition-opacity shrink-0 cursor-pointer"
          aria-label="Dismiss notification"
        >
          <X size={15} />
        </button>
      </motion.div>
    </AnimatePresence>
  );
};

export default Toast;
