// Next.js route-segment config (dynamic/revalidate) isn't inherited through
// a re-exported component — must be declared here too, or this page stays
// statically frozen at build time even though /catalog itself is dynamic.
export const dynamic = 'force-dynamic';

export { default } from './catalog/page';
