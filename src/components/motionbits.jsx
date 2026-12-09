import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useScroll, useSpring } from 'motion/react';

/* Small shared animation pieces built on Motion. MotionConfig reducedMotion="user" in App
   turns their movement off for people who ask their system for less motion. */

export const spring = { type: 'spring', stiffness: 380, damping: 32 };
export const soft = { type: 'spring', stiffness: 160, damping: 22 };

/* Children fade and rise into place, one after another, when the group scrolls into view. */
export const stagger = (gap = 0.07, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } }
});
export const rise = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: soft }
};
export const slideIn = {
  hidden: { opacity: 0, x: -18 },
  show: { opacity: 1, x: 0, transition: soft }
};

export function Reveal({ as = 'div', children, gap, delay, className, amount = 0.2, ...rest }) {
  const M = motion[as];
  return (
    <M className={className} variants={stagger(gap, delay)} initial="hidden" whileInView="show" viewport={{ once: true, amount }} {...rest}>
      {children}
    </M>
  );
}

/* A number that counts up the first time it is seen. */
export function CountUp({ to, dur = 1.1 }) {
  const ref = useRef();
  const seen = useInView(ref, { once: true });
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!seen) return;
    const c = animate(0, to, { duration: dur, ease: [0.16, 1, 0.3, 1], onUpdate: x => setV(Math.round(x)) });
    return () => c.stop();
  }, [seen, to, dur]);
  return <span ref={ref}>{v}</span>;
}

/* Thin bar along the top of the window showing how far down the page you are. */
export function ScrollBar() {
  const { scrollYProgress } = useScroll();
  const x = useSpring(scrollYProgress, { stiffness: 200, damping: 30, restDelta: 0.001 });
  return <motion.div className="scrollbar" style={{ scaleX: x }} aria-hidden="true" />;
}

/* Progress ring: an SVG circle that draws itself to `value` (0..1). */
export function Ring({ value, size = 64, stroke = 7, color = 'var(--slate)', children }) {
  const r = (size - stroke) / 2;
  return (
    <span className="ringwrap" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--panel)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: Math.max(0.001, value), opacity: value > 0 ? 1 : 0 }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <span className="ringin">{children}</span>
    </span>
  );
}

/* A short burst of coloured confetti from the centre of its parent. */
const BURST = ['var(--red)', 'var(--gold)', 'var(--slate)', 'var(--c3)', 'var(--c4)'];
export function Burst({ n = 26 }) {
  const [parts] = useState(() => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = 70 + Math.random() * 90;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d - 30, r: Math.random() * 360, c: BURST[i % BURST.length], s: 6 + Math.random() * 6 };
  }));
  return (
    <span className="burst" aria-hidden="true">
      {parts.map((p, i) => (
        <motion.i key={i} style={{ background: p.c, width: p.s, height: p.s * 0.6 }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.4 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 60], opacity: [1, 1, 0], rotate: p.r, scale: 1 }}
          transition={{ duration: 1.3, ease: 'easeOut' }} />
      ))}
    </span>
  );
}
