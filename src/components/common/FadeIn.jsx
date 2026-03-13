import { motion } from "motion/react";

const ease = [0.25, 0.46, 0.45, 0.94];

/** Fade-in + slide-up wrapper. Use `delay` to stagger siblings. */
export default function FadeIn({ children, delay = 0, y = 18, duration = 0.5, className, style, once = true, immediate = false }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      {...(immediate
        ? { animate: { opacity: 1, y: 0 } }
        : { whileInView: { opacity: 1, y: 0 }, viewport: { once, margin: "80px" } }
      )}
      transition={{ duration, delay, ease }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

/** Staggered container — children animate one after another */
export function StaggerIn({ children, stagger = 0.06, delay = 0, className, style }) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-40px" }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: stagger, delayChildren: delay } },
      }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

/** Individual stagger child — use inside StaggerIn */
export function StaggerChild({ children, y = 14, className, style }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y },
        visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease } },
      }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}
