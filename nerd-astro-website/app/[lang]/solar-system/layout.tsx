import type { ReactNode } from 'react';
import '@/components/trajectory/trajectory.css';
import './solar.css';

/** Planets, small bodies and meteors: the look of the solar system map (trajectory.css) with a few parts of its own. */
export default function SolarLayout({ children }: { children: ReactNode }) { return <div className="lx so-page">{children}</div>; }
