import { App as Reg } from '../registry.js';

/* The lessons the film shows, in order. */
const SHOWN = ['circuit-breaker', 'dijkstra', 'sorting', 'web-typeahead', 'mob-offline', 'mob-releases'];

/* The 45-second explainer. Its captions are part of the picture, and nothing but the poster loads until it is played. */
export default function Film() {
  const base = import.meta.env.BASE_URL;
  return (
    <section className="film" aria-labelledby="film-h">
      <video controls preload="none" playsInline width="1920" height="1080" poster={base + 'explainer.jpg'} src={base + 'explainer.mp4'} aria-label="Moving Parts explainer, 45 seconds, with spoken narration and captions" />
      <div className="film-t">
        <h2 id="film-h">Watch the 45-second tour</h2>
        <p>Then open a lesson from it and break the model yourself.</p>
        <ul>{SHOWN.map(id => <li key={id}><a href={'#' + id}>{Reg.byId[id].title}</a></li>)}</ul>
      </div>
    </section>
  );
}
