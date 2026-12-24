// Runs after the document is loaded but **before** React hydration, which is
// the whole point of it being here: the snow over the homepage used to be a
// client component, so it could not appear until the entire page had streamed
// and hydrated — measurably half a second after the page was already on
// screen. Started from here it no longer waits for the React tree at all.
//
// Everything heavier belongs in a component: this file runs on every route
// and Next warns past 16 ms of initialisation. `syncSnow` returns immediately
// on anything but the homepage.
import { syncSnow } from "@/lib/snow";

syncSnow(window.location.pathname);

/** Client navigations: leaving the homepage takes the snow down with it. */
export function onRouterTransitionStart(url: string) {
  syncSnow(new URL(url, window.location.origin).pathname);
}
