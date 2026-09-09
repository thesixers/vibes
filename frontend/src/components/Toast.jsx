import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

const icons = {
  success: <CheckCircle2 className="text-green-500" size={20} />,
  error: <AlertCircle className="text-red-500" size={20} />,
  info: <Info className="text-blue-500" size={20} />,
};

const Toast = ({ message, type = "info", onClose }) => {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 50, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
        className="pointer-events-auto glass flex items-center gap-3 px-4 py-3 rounded-2xl min-w-[300px] max-w-sm shadow-xl border border-white/20 dark:border-white/10"
      >
        <div className="flex-shrink-0">{icons[type] || icons.info}</div>

        <div className="flex-1 text-sm font-medium text-text-main">
          {message}
        </div>

        <button
          onClick={onClose}
          className="p-1 rounded-full text-text-muted hover:text-text-main hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <X size={16} />
        </button>
      </motion.div>
    </AnimatePresence>
  );
};

export default Toast;
