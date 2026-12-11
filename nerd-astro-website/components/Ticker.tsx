/** Endless line of deep-sky objects people actually shoot from Poland. Pure CSS animation. */
const OBJ = ['M42 Orion', 'M31 Andromeda', 'NGC 7000 North America', 'M45 Pleiades', 'IC 1396 Elephant’s Trunk', 'M101 Pinwheel', 'NGC 6960 Veil', 'M27 Dumbbell',
  'IC 434 Horsehead', 'M81 · M82', 'NGC 2237 Rosette', 'M51 Whirlpool', 'Sh2-129 Flying Bat', 'M13 Hercules', 'IC 1805 Heart', 'M33 Triangulum'];

export default function Ticker() {
  const row = (k: string) => OBJ.map((o) => <span key={k + o}><i>✦</i>{o}</span>);
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker__track">{row('a')}{row('b')}</div>
    </div>
  );
}
