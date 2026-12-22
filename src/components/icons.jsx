import {
  BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, Code, Eye, FlaskConical, Hand, Images, Menu, MessageCircleQuestionMark,
  MousePointerClick, Pause, Play, RotateCcw, SkipBack, SkipForward, TriangleAlert, X
} from 'lucide-react';

/* Interface icons by short name. The pictures used in lessons are in pictos.js. */
const I = {
  play: Play, pause: Pause, next: SkipForward, prev: SkipBack, reset: RotateCcw, menu: Menu, check: Check, x: X, picture: Images, eye: Eye, flask: FlaskConical,
  warn: TriangleAlert, code: Code, quiz: MessageCircleQuestionMark, left: ChevronLeft, right: ChevronRight, down: ChevronDown, book: BookOpen, click: MousePointerClick, hand: Hand
};
export const Icon = ({ n, className = '' }) => { const C = I[n]; return <C aria-hidden="true" className={'ic ' + className} />; };
